import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { useToast } from '../context/ToastContext.jsx';

export default function Invite({ code, big = false }) {
  const toast = useToast();
  const [qr, setQr] = useState('');
  const link = `${window.location.origin}/p/${code}`;

  useEffect(() => {
    QRCode.toDataURL(link, { margin: 1, width: big ? 480 : 240, color: { dark: '#17181c', light: '#ffffff' } })
      .then(setQr)
      .catch(() => setQr(''));
  }, [link, big]);

  async function copy(text, what) {
    try {
      await navigator.clipboard.writeText(text);
      toast(`Đã chép ${what}`, 'success');
    } catch {
      // clipboard chỉ chạy trên https hoặc localhost
      toast('Không chép tự động được, bạn bôi đen rồi chép tay nhé', 'error');
    }
  }

  return (
    <div className={big ? 'invite invite-big' : 'invite'}>
      {qr && <img className="invite-qr" src={qr} alt={'Mã QR vào phòng ' + code} />}
      <div className="invite-text">
        <div className="invite-label">Mã phòng</div>
        <button type="button" className="invite-code" onClick={() => copy(code, 'mã phòng')} title="Bấm để chép">
          {code}
        </button>
        <div className="invite-link">{link.replace(/^https?:\/\//, '')}</div>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => copy(link, 'link')}>
          Chép link
        </button>
      </div>
    </div>
  );
}
