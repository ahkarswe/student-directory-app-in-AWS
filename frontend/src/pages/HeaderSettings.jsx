import { useState } from "react";
import { updateHeaderName } from "../services/api.js";

function HeaderSettings({ headerName, onHeaderNameUpdate }) {
  const [value, setValue] = useState(headerName);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");

    try {
      const result = await updateHeaderName(value);
      setValue(result.headerName);
      onHeaderNameUpdate(result.headerName);
      setMessage("Header name updated.");
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="page-section narrow-section">
      <div className="page-heading">
        <div>
          <p className="eyebrow">Super Admin</p>
          <h1>Header name</h1>
        </div>
      </div>

      <p>Choose the name displayed in the application header for all users.</p>
      {error && <p className="state-message error-message">{error}</p>}
      {message && <p className="state-message success-message">{message}</p>}

      <form className="student-form" onSubmit={handleSubmit}>
        <div className="form-grid">
          <label>
            Application name
            <input
              value={value}
              onChange={(event) => setValue(event.target.value)}
              maxLength={80}
              required
            />
          </label>
        </div>
        <div className="form-actions">
          <button type="submit" className="button button-primary" disabled={saving}>
            {saving ? "Saving..." : "Save header name"}
          </button>
        </div>
      </form>
    </section>
  );
}

export default HeaderSettings;
