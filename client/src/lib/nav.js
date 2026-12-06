// chỉ nhận đường dẫn nội bộ, tránh kiểu ?next=https://trang-la
export function nextPath(params) {
  const next = params.get('next') || '/';
  return next.startsWith('/') && !next.startsWith('//') ? next : '/';
}
