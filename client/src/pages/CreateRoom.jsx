import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import http, { errorMessage } from '../api/http.js';
import { useAuth } from '../context/AuthContext.jsx';
import { MODES } from '../lib/modes.js';
import useAvailableModes from '../lib/useAvailableModes.js';
import Thumb from '../components/Thumb.jsx';

export default function CreateRoom() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [modeId, setModeId] = useState('territory');
  const [name, setName] = useState(`Phòng của ${user.displayName}`);
  const [size, setSize] = useState(1);
  const [cooldown, setCooldown] = useState(MODES.territory.defaults.cooldown);
  const [minutes, setMinutes] = useState(5);
  const [teams, setTeams] = useState(2);
  const [templateId, setTemplateId] = useState('');
  const [isPublic, setIsPublic] = useState(false);
  const [templates, setTemplates] = useState(null);
  const [templatesError, setTemplatesError] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const mode = MODES[modeId];
  const modes = useAvailableModes();

  useEffect(() => {
    const controller = new AbortController();
    http
      .get('/templates', { signal: controller.signal })
      .then((res) => {
        setTemplates(res.data);
        if (res.data.length > 0) setTemplateId(res.data[0].id);
      })
      .catch((err) => {
        if (!controller.signal.aborted) setTemplatesError(errorMessage(err));
      });
    return () => controller.abort();
  }, []);

  function chooseMode(id) {
    const next = MODES[id];
    setModeId(id);
    setCooldown(next.defaults.cooldown);
    if (next.sizes) setSize(next.defaults.size);
    if (next.durations) setMinutes(next.defaults.duration);
    setError('');
  }

  async function submit(e) {
    e.preventDefault();
    if (name.trim().length < 2) return setError('Tên phòng cần ít nhất 2 ký tự');
    if (mode.needsTemplate && !templateId) return setError('Hãy chọn một tranh mẫu');

    const body = { name: name.trim(), mode: modeId, cooldownMs: cooldown * 1000, isPublic };
    if (mode.sizes) {
      body.width = mode.sizes[size].width;
      body.height = mode.sizes[size].height;
    }
    if (mode.durations) body.durationSec = minutes * 60;
    if (mode.hasTeams) body.teamCount = teams;
    if (mode.needsTemplate) body.templateId = templateId;

    setBusy(true);
    try {
      const { data } = await http.post('/rooms', body);
      navigate('/p/' + data.code);
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }

  return (
    <form className="create" onSubmit={submit}>
      <h1>Tạo phòng</h1>

      <fieldset className="mode-picker">
        <legend>Chế độ chơi</legend>
        {modes.map((m) => (
          <label key={m.id} className={m.id === modeId ? 'card mode-option selected' : 'card mode-option'}>
            <input type="radio" name="mode" checked={m.id === modeId} onChange={() => chooseMode(m.id)} />
            <strong>{m.name}</strong>
            <span>{m.tagline}</span>
          </label>
        ))}
      </fieldset>
      <p className="hint">{mode.description}</p>

      <div className="card create-form">
        <label className="field">
          <span>Tên phòng</span>
          <input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />
        </label>

        <div className="field-row">
          {mode.sizes && (
            <label className="field">
              <span>Kích thước tranh</span>
              <select value={size} onChange={(e) => setSize(Number(e.target.value))}>
                {mode.sizes.map((s, i) => (
                  <option key={s.label} value={i}>
                    {s.label}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="field">
            <span>Thời gian chờ giữa hai lần đặt</span>
            <select value={cooldown} onChange={(e) => setCooldown(Number(e.target.value))}>
              {mode.cooldowns.map((s) => (
                <option key={s} value={s}>
                  {String(s).replace('.', ',')} giây
                </option>
              ))}
            </select>
          </label>
          {mode.durations && (
            <label className="field">
              <span>Thời lượng một ván</span>
              <select value={minutes} onChange={(e) => setMinutes(Number(e.target.value))}>
                {mode.durations.map((m) => (
                  <option key={m} value={m}>
                    {m} phút
                  </option>
                ))}
              </select>
            </label>
          )}
          {mode.hasTeams && (
            <label className="field">
              <span>Số đội</span>
              <select value={teams} onChange={(e) => setTeams(Number(e.target.value))}>
                {[2, 3, 4].map((n) => (
                  <option key={n} value={n}>
                    {n} đội
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>

        {mode.needsTemplate && (
          <div className="field">
            <span>Tranh mẫu</span>
            {templatesError && <p className="form-error" role="status">{templatesError}</p>}
            {!templates && !templatesError && <p className="hint" role="status">Đang tải tranh mẫu...</p>}
            {templates?.length === 0 && <p className="hint">Chưa có tranh mẫu nào. Quản trị viên có thể thêm tranh.</p>}
            <div className="template-grid">
              {templates?.map((t) => (
                <label key={t.id} className={t.id === templateId ? 'template-option selected' : 'template-option'}>
                  <input
                    type="radio"
                    name="template"
                    checked={t.id === templateId}
                    onChange={() => setTemplateId(t.id)}
                  />
                  <Thumb width={t.width} height={t.height} cells={t.cells} />
                  <span>{t.name}</span>
                  <small>
                    {t.width}×{t.height}
                  </small>
                </label>
              ))}
            </div>
          </div>
        )}

        <label className="check">
          <input type="checkbox" checked={isPublic} onChange={(e) => setIsPublic(e.target.checked)} />
          Hiện phòng này ở trang chủ để ai cũng vào được
        </label>

        {error && <p className="form-error">{error}</p>}
        <button className="btn btn-primary btn-lg" disabled={busy}>
          {busy ? 'Đang tạo...' : 'Tạo phòng'}
        </button>
      </div>
    </form>
  );
}
