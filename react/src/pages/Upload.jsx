import { useState, useCallback, useRef } from 'react';

// ── Column map: CSV position → DB field (null = skip) ─────────────────────────
const COL_MAP = [
    'other_number',                // 0  Other Number
    'official_reg_no',             // 1  Official Reg No
    'registration_collection_no',  // 2  Registration Collection Number
    'collection_type',             // 3  Collection Type
    'title',                       // 4  Description 1: Title
    'artist_manufacturer',         // 5  Description 2: Artist/Manufacturer
    'materials',                   // 6  Description 3: Materials
    'dimensions',                  // 7  Dimensions
    null,                          // 8  (empty column — Excel artefact)
    'files_documents',             // 9  Files/Documents
    'images',                      // 10 Images
    'location',                    // 11 Location
    'donor_names',                 // 12 Donors Names
    'registrar_date_notes',        // 13 Registrar/date/notes
    'urgent',                      // 14 URGENT
];

const PREVIEW_COLS = [
    { key: 'official_reg_no',            label: 'Reg No' },
    { key: 'other_number',               label: 'Other No' },
    { key: 'registration_collection_no', label: 'Collection No' },
    { key: 'collection_type',            label: 'Type' },
    { key: 'title',                      label: 'Title' },
    { key: 'artist_manufacturer',        label: 'Artist/Maker' },
    { key: 'materials',                  label: 'Materials' },
    { key: 'location',                   label: 'Location' },
    { key: 'urgent',                     label: 'Urgent' },
];

const BATCH_SIZE = 100;

// ── CSV parser ────────────────────────────────────────────────────────────────
function parseCSVLine(line) {
    const fields = [];
    let i = 0;
    const len = line.length;

    while (i <= len) {
        if (i === len) break;

        if (line[i] === '"') {
            // Quoted field
            i++;
            let val = '';
            while (i < len) {
                if (line[i] === '"') {
                    if (i + 1 < len && line[i + 1] === '"') {
                        val += '"';
                        i += 2;
                    } else {
                        i++;
                        break;
                    }
                } else {
                    val += line[i++];
                }
            }
            fields.push(val);
            if (i < len && line[i] === ',') i++;
        } else {
            // Unquoted field — read until next comma
            const start = i;
            while (i < len && line[i] !== ',') i++;
            fields.push(line.slice(start, i));
            if (i < len) i++; // skip comma
        }
    }

    return fields;
}

function parseCSV(text) {
    const lines = text.split(/\r?\n/);
    const rows = [];

    // Start at row 1 — skip header
    for (let li = 1; li < lines.length; li++) {
        const line = lines[li].trim();
        if (!line) continue;

        const fields = parseCSVLine(line);
        const row = {};
        let hasData = false;

        for (let j = 0; j < COL_MAP.length; j++) {
            const key = COL_MAP[j];
            if (!key) continue;
            const raw = fields[j] != null ? fields[j].trim() : '';
            row[key] = raw || null;
            if (raw) hasData = true;
        }

        if (hasData) rows.push(row);
    }

    return rows;
}

// ── Component ─────────────────────────────────────────────────────────────────
export default function Upload() {
    const [dragOver, setDragOver]       = useState(false);
    const [file, setFile]               = useState(null);
    const [rows, setRows]               = useState([]);
    const [fileError, setFileError]     = useState(null);
    const [importing, setImporting]     = useState(false);
    const [progress, setProgress]       = useState({ done: 0, total: 0 });
    const [result, setResult]           = useState(null);
    const inputRef                      = useRef(null);

    const reset = () => {
        setFile(null);
        setRows([]);
        setFileError(null);
        setResult(null);
        setProgress({ done: 0, total: 0 });
        if (inputRef.current) inputRef.current.value = '';
    };

    const processFile = useCallback((f) => {
        setResult(null);
        setFileError(null);
        setRows([]);

        const ext = f.name.split('.').pop().toLowerCase();
        if (ext !== 'csv') {
            setFileError(`"${f.name}" is not a CSV file. Please select a .csv file.`);
            setFile(null);
            return;
        }

        setFile(f);

        const reader = new FileReader();
        reader.onload = (e) => {
            try {
                const parsed = parseCSV(e.target.result);
                if (parsed.length === 0) {
                    setFileError('The CSV file contains no data rows.');
                    setFile(null);
                    return;
                }
                setRows(parsed);
            } catch (err) {
                setFileError('Failed to parse CSV. Please check the file format.');
                setFile(null);
            }
        };
        reader.readAsText(f);
    }, []);

    const onDrop = useCallback((e) => {
        e.preventDefault();
        setDragOver(false);
        const f = e.dataTransfer.files?.[0];
        if (f) processFile(f);
    }, [processFile]);

    const onDragOver = (e) => { e.preventDefault(); setDragOver(true); };
    const onDragLeave = () => setDragOver(false);

    const onFileInput = (e) => {
        const f = e.target.files?.[0];
        if (f) processFile(f);
    };

    const runImport = async () => {
        if (!rows.length) return;

        setImporting(true);
        setResult(null);

        const batches = [];
        for (let i = 0; i < rows.length; i += BATCH_SIZE) {
            batches.push(rows.slice(i, i + BATCH_SIZE));
        }

        setProgress({ done: 0, total: batches.length });

        let totalInserted = 0;
        let totalFailed   = 0;
        const allErrors   = [];

        for (let b = 0; b < batches.length; b++) {
            try {
                const res = await fetch('/api/artifacts/import', {
                    method:      'POST',
                    credentials: 'include',
                    headers:     { 'Content-Type': 'application/json' },
                    body:        JSON.stringify({ rows: batches[b] }),
                });

                const data = await res.json();

                if (!res.ok) {
                    // Entire batch failed
                    totalFailed += batches[b].length;
                    allErrors.push(`Batch ${b + 1}: ${data.msg || data.message || 'Server error'}`);
                } else {
                    totalInserted += data.data?.inserted ?? 0;
                    totalFailed   += data.data?.failed   ?? 0;
                    if (data.data?.errors?.length) {
                        allErrors.push(...data.data.errors.map(e => `${e.row}: ${e.error}`));
                    }
                }
            } catch {
                totalFailed += batches[b].length;
                allErrors.push(`Batch ${b + 1}: Network error`);
            }

            setProgress({ done: b + 1, total: batches.length });
        }

        setResult({ inserted: totalInserted, failed: totalFailed, errors: allErrors });
        setImporting(false);
    };

    const pct = progress.total > 0
        ? Math.round((progress.done / progress.total) * 100)
        : 0;

    // ── Render ────────────────────────────────────────────────────────────────
    return (
        <div className="page page-wide">
            <div className="page-header">
                <h1>CSV Import</h1>
                {file && !importing && (
                    <button className="btn-secondary btn-compact" onClick={reset}>
                        Clear
                    </button>
                )}
            </div>

            {/* Drop zone — shown only when no file loaded */}
            {!file && (
                <div
                    className={`upload-dropzone${dragOver ? ' upload-dropzone-over' : ''}`}
                    onDrop={onDrop}
                    onDragOver={onDragOver}
                    onDragLeave={onDragLeave}
                    onClick={() => inputRef.current?.click()}
                    role="button"
                    tabIndex={0}
                    onKeyDown={e => (e.key === 'Enter' || e.key === ' ') && inputRef.current?.click()}
                    aria-label="Click or drag a CSV file here"
                >
                    <input
                        ref={inputRef}
                        type="file"
                        accept=".csv,text/csv"
                        className="upload-input-hidden"
                        onChange={onFileInput}
                    />
                    <svg className="upload-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <polyline points="16 16 12 12 8 16" />
                        <line x1="12" y1="12" x2="12" y2="21" />
                        <path d="M20.39 18.39A5 5 0 0 0 18 9h-1.26A8 8 0 1 0 3 16.3" />
                    </svg>
                    <p className="upload-dropzone-label">
                        {dragOver ? 'Drop to load' : 'Drag & drop a CSV file here'}
                    </p>
                    <p className="upload-dropzone-sub">or click to browse — CSV files only</p>
                </div>
            )}

            {/* File validation error */}
            {fileError && (
                <div className="upload-error-banner">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
                    {fileError}
                    <button className="upload-error-dismiss" onClick={() => setFileError(null)} aria-label="Dismiss">✕</button>
                </div>
            )}

            {/* File loaded — info bar + preview */}
            {file && rows.length > 0 && (
                <>
                    <div className="upload-file-bar">
                        <div className="upload-file-info">
                            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
                            <span className="upload-filename">{file.name}</span>
                            <span className="upload-filesize">({(file.size / 1024).toFixed(1)} KB)</span>
                        </div>
                        <span className="upload-row-badge">{rows.length.toLocaleString()} rows ready</span>
                    </div>

                    {/* Preview table */}
                    <div className="upload-preview-wrap">
                        <div className="upload-section-label">Preview — first 5 rows</div>
                        <div className="upload-table-scroll">
                            <table className="upload-table">
                                <thead>
                                    <tr>
                                        {PREVIEW_COLS.map(c => (
                                            <th key={c.key}>{c.label}</th>
                                        ))}
                                    </tr>
                                </thead>
                                <tbody>
                                    {rows.slice(0, 5).map((row, i) => (
                                        <tr key={i}>
                                            {PREVIEW_COLS.map(c => (
                                                <td key={c.key} title={row[c.key] || ''}>
                                                    {row[c.key]
                                                        ? row[c.key].length > 40
                                                            ? row[c.key].slice(0, 40) + '…'
                                                            : row[c.key]
                                                        : <span className="upload-null">—</span>
                                                    }
                                                </td>
                                            ))}
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                        {rows.length > 5 && (
                            <p className="upload-preview-more">
                                + {(rows.length - 5).toLocaleString()} more rows not shown
                            </p>
                        )}
                    </div>

                    {/* Import button / progress */}
                    {!importing && !result && (
                        <button className="btn-primary btn-compact upload-import-btn" onClick={runImport}>
                            Import {rows.length.toLocaleString()} rows into Artifacts
                        </button>
                    )}
                </>
            )}

            {/* Progress */}
            {importing && (
                <div className="upload-progress-wrap">
                    <div className="upload-progress-label">
                        Importing… batch {progress.done} of {progress.total}
                        <span className="upload-progress-pct">{pct}%</span>
                    </div>
                    <div className="upload-progress-track">
                        <div className="upload-progress-bar" style={{ width: `${pct}%` }} />
                    </div>
                </div>
            )}

            {/* Result */}
            {result && (
                <div className={`upload-result ${result.failed === 0 ? 'upload-result-success' : 'upload-result-partial'}`}>
                    <div className="upload-result-stats">
                        <div className="upload-stat">
                            <span className="upload-stat-num success-text">{result.inserted.toLocaleString()}</span>
                            <span className="upload-stat-label">inserted</span>
                        </div>
                        {result.failed > 0 && (
                            <div className="upload-stat">
                                <span className="upload-stat-num error-text">{result.failed.toLocaleString()}</span>
                                <span className="upload-stat-label">failed</span>
                            </div>
                        )}
                    </div>
                    {result.errors.length > 0 && (
                        <details className="upload-errors-detail">
                            <summary>{result.errors.length} error{result.errors.length !== 1 ? 's' : ''}</summary>
                            <ul className="upload-errors-list">
                                {result.errors.slice(0, 20).map((e, i) => (
                                    <li key={i}>{e}</li>
                                ))}
                                {result.errors.length > 20 && (
                                    <li>…and {result.errors.length - 20} more</li>
                                )}
                            </ul>
                        </details>
                    )}
                    <button className="btn-secondary btn-compact" onClick={reset} style={{ marginTop: '1rem' }}>
                        Upload another file
                    </button>
                </div>
            )}
        </div>
    );
}
