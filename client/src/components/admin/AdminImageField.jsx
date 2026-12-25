import { useState } from 'react';
import { api } from '../../api.js';
import { HOSPITAL_MEDIA_OPTIONS } from '../../context/SiteContentContext.jsx';
import { prepareImageUpload } from '../../utils/imageUpload.js';
import Img from '../Img.jsx';

export default function AdminImageField({
  label = 'Section / Card Image',
  value = '',
  onChange,
  onNotify,
}) {
  const [uploading, setUploading] = useState(false);

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const uploaded = await api.uploadAdminImage(await prepareImageUpload(file));
      onChange(uploaded.url);
      onNotify?.('Image uploaded and ready to save.');
    } catch (err) {
      onNotify?.(err.message || 'Image upload failed.', 'error');
    } finally {
      setUploading(false);
    }
  };

  const libraryMatch = HOSPITAL_MEDIA_OPTIONS.some((opt) => opt.value === value) ? value : '';

  return (
    <div className="admin-upload-box">
      <Img
        sizes="160px"
        src={value || '/assets/diagnostics-photo.png'}
        alt={label}
        className="admin-upload-preview"
      />
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }}>
        <label className="admin-field" style={{ gap: 4 }}>
          <span>{label} — Upload from Device (PNG, JPG, WEBP · Max 5MB)</span>
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={handleFileChange}
            disabled={uploading}
          />
          {uploading && <span style={{ fontSize: 12, color: 'var(--cerulean)' }}>Uploading image...</span>}
        </label>

        <div className="admin-form-grid-2" style={{ gap: 8, alignItems: 'end' }}>
          <label className="admin-field" style={{ gap: 4 }}>
            <span>Hospital Media Library</span>
            <select
              className="select"
              value={libraryMatch}
              onChange={(e) => {
                if (e.target.value) onChange(e.target.value);
              }}
            >
              <option value="">Custom / Uploaded image</option>
              {HOSPITAL_MEDIA_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          <label className="admin-field" style={{ gap: 4 }}>
            <span>Image Path or HTTPS URL</span>
            <input
              type="text"
              className="input"
              value={value || ''}
              onChange={(e) => onChange(e.target.value)}
              placeholder="/assets/... or /uploads/..."
            />
          </label>
        </div>
      </div>
    </div>
  );
}
