import { PALETTE, COLOR_NAMES } from '../lib/palette.js';

export default function ColorPicker({ value, onChange }) {
  return (
    <div className="colors" role="radiogroup" aria-label="Chọn màu">
      {PALETTE.map((hex, i) => (
        <button
          key={hex}
          type="button"
          role="radio"
          aria-checked={i === value}
          aria-label={COLOR_NAMES[i]}
          title={COLOR_NAMES[i]}
          className={i === value ? 'color selected' : 'color'}
          style={{ background: hex }}
          onClick={() => onChange(i)}
        />
      ))}
    </div>
  );
}
