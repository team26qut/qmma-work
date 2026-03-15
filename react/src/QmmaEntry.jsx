import { useEffect, useState } from "react";
import Papa from "papaparse";

export default function QmmaEntry() {
    const [columns, setColumns] = useState([]);
    const [formData, setFormData] = useState({});

    // Load CSV headers
    useEffect(() => {
        async function loadCsv() {
            const res = await fetch("/qmma/data/QMMA CSV.csv");
            const text = await res.text();
            const parsed = Papa.parse(text, { header: true });
            const cleanHeaders = (parsed.meta.fields || [])
                .filter((col) => col && col.trim().length > 0 && !col.startsWith("_"));
            setColumns(cleanHeaders);

        }
        loadCsv();
    }, []);

    const handleChange = (col, value) => {
        setFormData((prev) => ({ ...prev, [col]: value }));
    };

    const handleSubmit = (e) => {
        e.preventDefault();
        console.log("Form submitted:", formData);
        alert("Form data logged to console!");
    };

    return (
        <div
            style={{
                backgroundImage: "url('/images/background.jpeg')",
                backgroundSize: "cover",
                backgroundPosition: "center",
                minHeight: "100vh",
                fontFamily: "system-ui, sans-serif",
                color: "#fff",
                textShadow: "0 0 6px rgba(0,0,0,0.6)",
                margin: 0
            }}
        >
            <h1 style={{ textAlign: "center", marginBottom: "1rem" }}>QMMA Entry</h1>
            <p style={{ textAlign: "center", marginBottom: "2rem" }}>
                We can automatically generate input labels directly from CSV columns.
            </p>

            <form
                onSubmit={handleSubmit}
                style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fill, minmax(250px, 1fr))",
                    gap: "1rem",
                    background: "rgba(0,0,0,0.5)",
                    padding: "2rem",
                    borderRadius: "12px",
                    maxWidth: "2000px",
                    margin: "auto"
                }}
            >
                {columns.map((col) => (
                    <div key={col} style={{ display: "flex", flexDirection: "column" }}>
                        <label style={{ marginBottom: "0.25rem", fontWeight: "bold" }}>
                            {col}
                        </label>
                        <input
                            type="text"
                            placeholder={`Enter ${col}`}
                            value={formData[col] || ""}
                            onChange={(e) => handleChange(col, e.target.value)}
                            style={{
                                padding: "0.5rem",
                                border: "1px solid #ccc",
                                borderRadius: "4px",
                                outline: "none",
                            }}
                        />
                    </div>
                ))}

                <button
                    type="submit"
                    style={{
                        gridColumn: "1 / -1",
                        marginTop: "1rem",
                        padding: "0.75rem",
                        border: "none",
                        borderRadius: "6px",
                        background: "#007bff",
                        color: "#fff",
                        fontSize: "1rem",
                        cursor: "pointer",
                        width: "250px"
                    }}
                >
                    Submit
                </button>
            </form>
        </div>
    );
}
