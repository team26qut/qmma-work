import { useState, useEffect, useRef, useCallback } from 'react';

// ── Config ────────────────────────────────────────────────────────────────────
const PAGE_SIZE = 200;

const COLUMNS = [
    { key: 'official_reg_no',            label: 'Official Reg No',  w: 138 },
    { key: 'other_number',               label: 'Other No',         w: 115 },
    { key: 'registration_collection_no', label: 'Collection No',    w: 138 },
    { key: 'collection_type',            label: 'Type',             w: 100 },
    { key: 'title',                      label: 'Title',            w: 260 },
    { key: 'artist_manufacturer',        label: 'Artist / Maker',   w: 170 },
    { key: 'materials',                  label: 'Materials',        w: 155 },
    { key: 'location',                   label: 'Location',         w: 138 },
    { key: 'urgent',                     label: 'Urgent',           w: 100 },
];
const COL_TOTAL = COLUMNS.length + 1; // +1 for row-number column

const ALL_FIELDS = [
    { key: 'official_reg_no',            label: 'Official Reg No',                       type: 'text',     required: true },
    { key: 'other_number',               label: 'Other Number',                           type: 'text' },
    { key: 'registration_collection_no', label: 'Registration / Collection No',           type: 'text' },
    { key: 'collection_type',            label: 'Collection Type',                        type: 'text' },
    { key: 'title',                      label: 'Title / Description',                   type: 'textarea' },
    { key: 'artist_manufacturer',        label: 'Artist / Manufacturer',                 type: 'textarea' },
    { key: 'materials',                  label: 'Materials',                              type: 'textarea' },
    { key: 'dimensions',                 label: 'Dimensions (L × B × W × H × Ø  mm)',   type: 'textarea', hint: 'Length, Breadth, Width, Height, Diameter in MM' },
    { key: 'files_documents',            label: 'Files / Documents',                     type: 'textarea' },
    { key: 'images',                     label: 'Images',                                type: 'textarea', hint: 'Archive HR, Working JPG, Thumbnail 72dpi, Watermarked' },
    { key: 'location',                   label: 'Location',                              type: 'text' },
    { key: 'donor_names',                label: 'Donor Names',                           type: 'textarea' },
    { key: 'registrar_date_notes',       label: 'Registrar / Date / Notes',              type: 'textarea' },
    { key: 'urgent',                     label: 'Urgent',                                type: 'text' },
];

// ── Helpers ───────────────────────────────────────────────────────────────────
function api(path, body) {
    return fetch(path, {
        method:      'POST',
        credentials: 'include',
        headers:     { 'Content-Type': 'application/json' },
        body:        JSON.stringify(body),
    }).then(r => r.json());
}

function clip(str, n = 42) {
    if (!str) return null;
    return str.length > n ? str.slice(0, n) + '…' : str;
}

function emptyForm() {
    return Object.fromEntries(ALL_FIELDS.map(f => [f.key, '']));
}

// ── Modal wrapper ─────────────────────────────────────────────────────────────
function Modal({ open, onClose, title, children }) {
    if (!open) return null;
    return (
        <div className="modal-backdrop" onClick={onClose}>
            <div className="modal-content modal-wide" onClick={(e) => e.stopPropagation()}>
                <div className="modal-header">
                    <h2>{title}</h2>
                    <button className="modal-close" onClick={onClose}>✕</button>
                </div>
                {children}
            </div>
        </div>
    );
}

// ── Shared artifact form ──────────────────────────────────────────────────────
function ArtifactForm({ initial = {}, onSubmit, onCancel, submitLabel = 'Save', loading, onRegChange }) {
    const [form, setForm] = useState(() => ({ ...emptyForm(), ...initial }));
    const [error, setError] = useState(null);

    const set = key => e => {
        const val = e.target.value;
        setForm(p => {
            const next = { ...p, [key]: val };
            if (key === 'official_reg_no' || key === 'registration_collection_no') {
                onRegChange?.(
                    key === 'official_reg_no'            ? val : next.official_reg_no,
                    key === 'registration_collection_no' ? val : next.registration_collection_no
                );
            }
            return next;
        });
        setError(null);
    };

    const handleSubmit = () => {
        if (!form.official_reg_no?.trim()) { setError('Official Reg No is required'); return; }
        onSubmit(form);
    };

    return (
        <div>
            <div className="af-form-grid">
                {ALL_FIELDS.map(f => (
                    <div key={f.key} className={`form-group${f.type === 'textarea' ? ' af-span2' : ''}`}>
                        <label>
                            {f.label}
                            {f.required && <span className="af-required"> *</span>}
                        </label>
                        {f.type === 'textarea' ? (
                            <textarea
                                className="af-textarea"
                                value={form[f.key] || ''}
                                onChange={set(f.key)}
                                placeholder={f.hint || ''}
                                rows={2}
                            />
                        ) : (
                            <input
                                value={form[f.key] || ''}
                                onChange={set(f.key)}
                                placeholder={f.hint || ''}
                            />
                        )}
                    </div>
                ))}
            </div>
            {error && <p className="error-text">{error}</p>}
            <div className="af-form-actions">
                <button className="btn-primary btn-compact" onClick={handleSubmit} disabled={loading}>
                    {loading ? 'Saving…' : submitLabel}
                </button>
                {onCancel && (
                    <button className="btn-secondary btn-compact" onClick={onCancel} disabled={loading}>
                        Cancel
                    </button>
                )}
            </div>
        </div>
    );
}

function GalleryWrapper({ uuid, uploadedFiles, setUploadedFiles, refreshKey }) {
    const [loading, setLoading] = useState(true);

    const removeFileFromList = async (id) => {
        setUploadedFiles((prev) =>
            prev.filter((f) => f.id !== id)
        );

        try {
            const target = uploadedFiles?.find((f) => f.id === id);

            if (!target?.key) return;

            await api("/api/artifacts/removeS3Media", {
                key: target.key,
            });
        } catch (err) {
            console.error("S3 DELETE FAILED:", err);
        }
    };

    const openFile = ({ url }) => {
        if (!url) return;

        window.open(url);
    };

    // Runs every time uuid or refresh keyChanges
    useEffect(() => {
        if (!uuid) return;

        const fetchMedia = async () => {
            try {
                setLoading(true);

                // API helper function wouldnt work here idk why
                const res = await fetch("/api/artifacts/download", {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                    },
                    body: JSON.stringify({ uuid }),
                });

                const data = await res.json();

                if (!res.ok) {
                    console.error("failed to get files");
                    return;
                }

                if (data?.data?.files) {
                    const files = data.data.files.map((file) => ({
                        ...file,
                        id: crypto.randomUUID(),
                    }));

                    setUploadedFiles(files);
                } else {
                    setUploadedFiles([]);
                }
            } catch (err) {
                console.error(err);
            } finally {
                setLoading(false);
            }
        };

        fetchMedia();
    }, [uuid, refreshKey]);

    // Just template for the media files in the gallery
    const MediaThumb = ({ file, onClick, onRemove }) => {
        const handleClick = () => onClick?.(file);

        const handleRemove = (e) => {
            e.stopPropagation();

            const ok = window.confirm("Remove this file?");
            if (!ok) return;

            onRemove?.(file.id);
        };

        const fileName = file.key?.split("/").pop();

        return (
            <div className="media-item" data-name={fileName} onClick={handleClick}>
                <div className="media-content">
                    <img src={file.url} alt={fileName || "file"} />
                </div>
                <button className="media-remove" onClick={handleRemove} type="button">
                    X
                </button>
            </div>
        );
    };

    // Maps all the media files in array to thumbnails in gallery
    return (
        <div>
            <div className="af-upload-label">Media Gallery</div>

            { loading ? ( <p>Loading...</p> ) 
            : (
                <div className="media-grid">
                    {(uploadedFiles ?? []).map((f) => (
                        <MediaThumb
                            key={f.id}
                            file={f}
                            onClick={openFile}
                            onRemove={removeFileFromList}
                        />
                    ))}
                </div>
            )}
        </div>
    );
}

// ── File upload zone ──────────────────────────────────────────────────────────
function ArtifactMedia({ uuid }) {
    const [dragOver,  setDragOver]  = useState(false);
    const [previewFiles, setPreviewFiles] = useState([]); // Locally stored
    const [uploadedFiles, setUploadedFiles] = useState([]); // S3 bucket
    const [uploading, setUploading] = useState(false);
    const [result,    setResult]    = useState(null);
    const [refreshKey, setRefreshKey] = useState(0);

    const inputRef = useRef(null);

    // Multi select drag n drop of files
    const pickFiles = (newFiles) => {
        const filesArray = Array.from(newFiles).filter(f => f instanceof File);

        const mapped = filesArray.map(file => ({
            id: crypto.randomUUID(),
            file,
            name: file.name,
            type: file.type,
            previewUrl: URL.createObjectURL(file)
        }));

        setPreviewFiles(prev => [...prev, ...mapped]);
        setResult(null);
    };

    // Like the one in gallery
    const removeFileFromList = (id) => {
        setPreviewFiles(prev => {
            const target = prev.find(f => f.id === id);

            if (target?.previewUrl?.startsWith("blob:")) {
                URL.revokeObjectURL(target.previewUrl);
            }

            return prev.filter(f => f.id !== id);
        });
    };

    const onDrop = e => {
        e.preventDefault();
        setDragOver(false);

        if (e.dataTransfer.previewFiles?.length) {
            pickFiles(e.dataTransfer.previewFiles);
        }
    };

    const handleUpload = async () => {
        if (previewFiles.length === 0) return;

        setUploading(true);
        setResult(null);

        try {
            const uploads = previewFiles.map(async (item) => {

                // Cant use api helper because not json, need form data for files
                const fd = new FormData();
                fd.append('file', item.file);
                fd.append('uuid', uuid);

                const res = await fetch('/api/artifacts/upload', {
                    method: 'POST',
                    credentials: 'include',
                    body: fd
                });

                const data = await res.json();

                if (!res.ok || data.error) {
                    throw new Error(data.msg || 'Upload failed');
                }

                return {
                    id: item.id,
                    name: item.name,
                    type: item.type,
                    size: item.file?.size,
                    previewUrl: item.previewUrl,
                    s3Key: data.path
                };
            });

            const results = await Promise.all(uploads);

            setResult({
                ok: true,
                msg: `Uploaded ${results.length} file(s)`
            });

            setPreviewFiles([]);
            setRefreshKey(prev => prev + 1);

            if (inputRef.current) {
                inputRef.current.value = '';
            }

        } catch (err) {
            setResult({
                ok: false,
                msg: err.message
            });
        } finally {
            setUploading(false);
        }
    };

    const FileThumb = ({ file }) => {
        const handleRemove = (e) => { e.stopPropagation(); removeFileFromList?.(file.id); };

        return (
            <div className="media-item">
                <div className="media-content">
                    {file.type?.startsWith("image/") ? <img src={file.previewUrl} alt={file.name} /> : <div className="media-fallback">{file.name}</div>}
                </div>
                <button className="media-remove" onClick={handleRemove} type="button">X</button>
            </div>
        );
    };

    const PreviewWrapper = () => (
        <div className="media-grid">
            {previewFiles.map(f => (
                <FileThumb key={f.id} file={f} />
            ))}
        </div>
    );

    return (
        <div className="af-upload-section">
            <div className="af-upload-label">
                Attach files
                {uuid && <span className="af-upload-path">→ Artifacts / {uuid} /</span>}
            </div>
            <div
                className={`af-dropzone${dragOver ? ' af-dropzone-over' : ''}`}
                onDrop={onDrop}
                onDragOver={e => { e.preventDefault(); setDragOver(true); }}
                onDragLeave={() => setDragOver(false)}
                onClick={() => inputRef.current?.click()}
                role="button" tabIndex={0}
                onKeyDown={e => (e.key === 'Enter' || e.key === ' ') && inputRef.current?.click()}
            >
                <input
                    ref={inputRef}
                    type="file"
                    multiple
                    style={{ display: 'none' }}
                    onChange={e => {
                        if (e.target.files?.length) {
                            pickFiles(e.target.files);
                        }
                    }}
                />
                {previewFiles.length ? (
                    <PreviewWrapper/>
                ) : (
                    <span className="af-dropzone-hint">
                        {dragOver ? 'Drop to attach' : 'Drag & drop or click to browse — any file type'}
                    </span>
                )}
            </div>
            {!!previewFiles.length && (
                <button className="btn-small af-upload-btn" onClick={handleUpload} disabled={uploading}>
                    {uploading ? 'Uploading…' : 'Upload'}
                </button>
            )}
            {result && (
                <p className={result.ok ? 'success-text' : 'error-text'} style={{ marginTop: '0.4rem', fontSize: '0.82rem' }}>
                    {result.msg}
                </p>
            )}
            <GalleryWrapper
                uuid={uuid}
                uploadedFiles={uploadedFiles}
                setUploadedFiles={setUploadedFiles}
                refreshKey={refreshKey}
            />
        </div>
    );
}

// ── Artifact Delete Form ───────────────────────────────────────────────────
function ArtifactDeleteForm({ artifact, onCancel, onDeleted }) {
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);

    const handleDelete = async () => {
        setLoading(true);
        setError(null);

        try {
            const data = await api('/api/artifacts/delete', {
                uuid: artifact.uuid
            });

            if (data.error) {
                setError(data.msg || 'Delete failed');
            } else {
                onDeleted?.();
            }
        } catch {
            setError('Network error');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="delete-form">
            <p>
                Delete <strong>{artifact.official_reg_no}</strong>?
                This cannot be undone.
            </p>

            {error && <p className="error-text">{error}</p>}

            <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button onClick={onCancel} disabled={loading}>
                    Cancel
                </button>

                <button
                    className="danger-button"
                    onClick={handleDelete}
                    disabled={loading}
                >
                    {loading ? 'Deleting...' : 'Confirm Delete'}
                </button>
            </div>
        </div>
    );
}

// ── New Entry modal content ───────────────────────────────────────────────────
function NewArtifactModal({ onCreated, onClose }) {
    const [loading,      setLoading]      = useState(false);
    const [created,      setCreated]      = useState(null);
    const [error,        setError]        = useState(null);
    const [liveRegNo,    setLiveRegNo]    = useState('');
    const [liveColNo,    setLiveColNo]    = useState('');

    const handleSubmit = async form => {
        setLoading(true); setError(null);
        try {
            const data = await api('/api/artifacts/create', form);
            if (data.error) {
                setError(data.msg || 'Create failed');
            } else {
                setCreated({
                    official_reg_no:            form.official_reg_no,
                    registration_collection_no: form.registration_collection_no,
                });
                onCreated?.();
            }
        } catch {
            setError('Network error');
        } finally {
            setLoading(false);
        }
    };

    if (created) {
        return (
            <div>
                <p className="success-text" style={{ marginBottom: '1.25rem' }}>
                    ✓ Artifact <strong>{created.official_reg_no}</strong> created successfully.
                </p>
                <p>
                    Upload Media via the Entry
                </p>
                <div className="af-form-actions" style={{ marginTop: '1.25rem' }}>
                    <button className="btn-primary btn-compact" onClick={onClose}>
                        Done
                    </button>
                </div>
            </div>
        );
    }

    return (
        <div>
            <ArtifactForm
                onSubmit={handleSubmit}
                onCancel={onClose}
                submitLabel="Create Artifact"
                loading={loading}
                onRegChange={(reg, col) => { setLiveRegNo(reg); setLiveColNo(col); }}
            />
            {error && <p className="error-text" style={{ marginTop: '0.5rem' }}>{error}</p>}
            <div className="af-detail-divider" />
        </div>
    );
}

// ── Expanded row detail ───────────────────────────────────────────────────────
function ArtifactDetailPanel({ artifact, onRefresh, onClose }) {
    const [loading,  setLoading]  = useState(false);
    const [feedback, setFeedback] = useState(null);
    const [showDelete, setShowDelete] = useState(false);

    const handleSave = async form => {
        setLoading(true); setFeedback(null);
        try {
            const data = await api('/api/artifacts/update', { uuid: artifact.uuid, ...form });
            if (data.error) {
                setFeedback({ ok: false, msg: data.msg || 'Save failed' });
            } else {
                setFeedback({ ok: true, msg: 'Saved' });
                onRefresh?.();
            }
        } catch {
            setFeedback({ ok: false, msg: 'Network error' });
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="af-detail-panel">
            <ArtifactForm
                initial={artifact}
                onSubmit={handleSave}
                onCancel={onClose}
                submitLabel="Save Changes"
                loading={loading}
            />
            {feedback && (
                <p className={feedback.ok ? 'success-text' : 'error-text'} style={{ marginTop: '0.5rem' }}>
                    {feedback.msg}
                </p>
            )}
            <div className="af-detail-divider" />
            <ArtifactMedia uuid={artifact.uuid}/> 
            <div className="af-detail-divider" />
            {!showDelete && (
                <div style={{ marginTop: '1rem' }}>
                    <button className="btn-small btn-danger" 
                        onClick={() => setShowDelete(true)}
                    >
                        Delete Artifact
                    </button>
                </div>
            )}
            {showDelete && (
                <ArtifactDeleteForm
                    artifact={artifact}
                    onCancel={() => setShowDelete(false)}
                    onDeleted={() => {
                        setShowDelete(false);
                        onRefresh?.();
                        onClose?.();
                    }}
                />
            )}
        </div>
    );
}

// ── Main page ─────────────────────────────────────────────────────────────────
export default function Artifacts() {
    const [rows,       setRows]       = useState([]);
    const [loading,    setLoading]    = useState(true);
    const [search,     setSearch]     = useState('');
    const [page,       setPage]       = useState(1);
    const [totalCount, setTotalCount] = useState(0);
    const [expandedId, setExpandedId] = useState(null);
    const [showNew,    setShowNew]    = useState(false);

    const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));

    const fetchArtifacts = useCallback(async (q, p) => {
        setLoading(true);
        try {
            const { search, filters } = parseSearch(q);

            const data = await api('/api/artifacts/search', { search, filters, page: p, limit: PAGE_SIZE });

            setRows(data?.data?.rows   ?? []);
            setTotalCount(data?.data?.count ?? 0);
        } catch {
            setRows([]);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => { fetchArtifacts('', 1); }, [fetchArtifacts]);

    const handleSearch = () => { setPage(1); setExpandedId(null); fetchArtifacts(search, 1); };
    const handleKeyDown = e => { if (e.key === 'Enter') handleSearch(); };

    const clearSearch = () => { setSearch(''); setPage(1); setExpandedId(null); fetchArtifacts('', 1); };

    const goPage = newPage => {
        if (newPage < 1 || newPage > totalPages) return;
        setPage(newPage);
        setExpandedId(null);
        fetchArtifacts(search, newPage);
    };

    const parseSearch = (input) => {

        const filters = {};
        const freeText = [];

        const aliases = {
            id: 'id',
            name: 'title',
            artist: 'artist_manufacturer',
            material: 'materials',
            reg: 'official_reg_no',
            notes: 'registrar_date_notes',
            donor: 'donor_names'
        };

        const validColumns = [
            'id',
            'other_number',
            'official_reg_no',
            'registration_collection_no',
            'collection_type',
            'title',
            'artist_manufacturer',
            'materials',
            'dimensions',
            'location',
            'donor_names',
            'registrar_date_notes',
            ...Object.keys(aliases)
        ];

        input.split(' ').forEach(term => {

            const eqIndex = term.indexOf('=');

            // no equals
            if (eqIndex <= 0) {
                freeText.push(term);
                return;
            }

            const rawKey = term.slice(0, eqIndex).trim();

            // not a valid filter key
            if (!validColumns.includes(rawKey)) {
                freeText.push(term);
                return;
            }

            const value = term.slice(eqIndex + 1).trim();

            if (!value) return;

            const actualKey = aliases[rawKey] || rawKey;

            filters[actualKey] = value.trim();

        });

        return {
            search: freeText.join(' ').trim(),
            filters
        };

    };


    const toggleExpand = id => setExpandedId(prev => prev === id ? null : id);

    const rowOffset = (page - 1) * PAGE_SIZE;

    return (
        <div className="af-page">
            {/* Header */}
            <div className="page-header af-page-header">
                <h1>
                    Artifacts
                    {totalCount > 0 && (
                        <span className="af-total-badge">{totalCount.toLocaleString()}</span>
                    )}
                </h1>
                <button className="btn-primary btn-compact" onClick={() => setShowNew(true)}>
                    + New Entry
                </button>
            </div>

            {/* Search */}
            <div className="search-bar af-search-bar">
                <input
                    type="text"
                    value={search}
                    onChange={e => setSearch(e.target.value)}
                    onKeyDown={handleKeyDown}
                    placeholder="Search by reg no, title, location, artist…"
                />
                <button className="btn-small" onClick={handleSearch}>Search</button>
                {search && (
                    <button className="btn-secondary btn-compact" onClick={clearSearch}>Clear</button>
                )}
            </div>

            {/* Table */}
            <div className="af-table-wrap">
                <table className="af-table">
                    <thead>
                        <tr>
                            <th className="af-th af-th-num">#</th>
                            {COLUMNS.map(c => (
                                <th key={c.key} className="af-th" style={{ width: c.w, minWidth: c.w }}>
                                    {c.label}
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {loading && (
                            <tr><td colSpan={COL_TOTAL} className="af-empty">Loading…</td></tr>
                        )}
                        {!loading && rows.length === 0 && (
                            <tr><td colSpan={COL_TOTAL} className="af-empty">No records found</td></tr>
                        )}
                        {!loading && rows.map((row, i) => {
                            const id       = row.uuid || row.id;
                            const expanded = expandedId === id;
                            return (
                                <>
                                    <tr
                                        key={id}
                                        className={`af-row${expanded ? ' af-row-expanded' : ''}`}
                                        onClick={() => toggleExpand(id)}
                                    >
                                        <td className="af-td af-td-num">{rowOffset + i + 1}</td>
                                        {COLUMNS.map(c => (
                                            <td
                                                key={c.key}
                                                className="af-td"
                                                style={{ maxWidth: c.w }}
                                                title={row[c.key] || ''}
                                            >
                                                <span className="af-cell">
                                                    {row[c.key] ? clip(row[c.key], c.key === 'title' ? 55 : 30) : ''}
                                                </span>
                                            </td>
                                        ))}
                                    </tr>
                                    {expanded && (
                                        <tr key={`${id}-detail`} className="af-detail-row">
                                            <td colSpan={COL_TOTAL} className="af-detail-td">
                                                <ArtifactDetailPanel
                                                    artifact={row}
                                                    onRefresh={() => fetchArtifacts(search, page)}
                                                    onClose={() => setExpandedId(null)}
                                                />
                                            </td>
                                        </tr>
                                    )}
                                </>
                            );
                        })}
                    </tbody>
                </table>
            </div>

            {/* Pagination */}
            {totalPages > 1 && (
                <div className="af-pagination">
                    <button
                        className="btn-secondary btn-compact af-page-btn"
                        onClick={() => goPage(page - 1)}
                        disabled={page <= 1}
                    >
                        ← Prev
                    </button>
                    <span className="af-page-info">
                        Page <strong>{page}</strong> of <strong>{totalPages}</strong>
                        <span className="af-page-count"> · {totalCount.toLocaleString()} records</span>
                    </span>
                    <button
                        className="btn-secondary btn-compact af-page-btn"
                        onClick={() => goPage(page + 1)}
                        disabled={page >= totalPages}
                    >
                        Next →
                    </button>
                </div>
            )}

            {/* New Entry modal */}
            <Modal
                open={showNew}
                onClose={() => setShowNew(false)}
                title="New Artifact Entry"
            >
                <NewArtifactModal
                    onCreated={() => fetchArtifacts(search, page)}
                    onClose={() => setShowNew(false)}
                />
            </Modal>
        </div>
    );
}
