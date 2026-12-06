// tự vẽ mấy icon cho nhẹ, khỏi cài thêm thư viện
const PATHS = {
  users: 'M16 19v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 17.5V19M10 10.5a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM20 19v-1.5a3.5 3.5 0 0 0-2.5-3.35M15.5 4.7a3 3 0 0 1 0 5.6',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7.5V12l3 2',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  fit: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5',
  share: 'M12 15V4M8 7.5 12 4l4 3.5M5 12v7h14v-7',
  download: 'M12 4v11M8 11.5l4 3.5 4-3.5M5 19h14',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4',
  eraser: 'M8.5 19h11M5.2 15.8 14 7l4.5 4.5-7.5 7.5H8.4l-3.2-3.2z',
  panel: 'M4 5h16v14H4zM14 5v14',
  back: 'M15 5l-7 7 7 7',
  play: 'M8 5.5v13l10-6.5z',
  pause: 'M8 5v14M16 5v14',
  flag: 'M6 21V4M6 5h11l-2 3.5L17 12H6',
  close: 'M6 6l12 12M18 6 6 18',
};

export default function Icon({ name, size = 18 }) {
  return (
    <svg
      className="icon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
