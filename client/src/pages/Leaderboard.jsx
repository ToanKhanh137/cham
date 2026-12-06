import { useEffect, useState } from 'react';
import http, { errorMessage } from '../api/http.js';
import { useAuth } from '../context/AuthContext.jsx';
import { number } from '../lib/format.js';

export default function Leaderboard() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    http
      .get('/leaderboard')
      .then((res) => setData(res.data))
      .catch((err) => setError(errorMessage(err)));
  }, []);

  if (error) return <p className="form-error">{error}</p>;
  if (!data) return <p className="page-loading">Đang tải...</p>;

  const myId = user && !user.guest ? user.id : null;

  return (
    <>
      <h1>Bảng xếp hạng</h1>
      <p className="hint">Chỉ tính người chơi có tài khoản. Trận thắng tính ở Chiếm đất và Chép tranh.</p>
      <div className="boards">
        <Board
          title="Thắng nhiều nhất"
          rows={data.wins}
          myId={myId}
          columns={[
            ['Thắng', (u) => number(u.wins)],
            ['Số trận', (u) => number(u.matches)],
          ]}
        />
        <Board title="Đặt nhiều ô nhất" rows={data.pixels} myId={myId} columns={[['Số ô', (u) => number(u.pixels)]]} />
      </div>
    </>
  );
}

function Board({ title, rows, columns, myId }) {
  return (
    <section className="card">
      <h2>{title}</h2>
      {rows.length === 0 ? (
        <p className="hint">Chưa có ai. Chơi một trận là có tên ở đây.</p>
      ) : (
        <table className="table">
          <thead>
            <tr>
              <th className="rank">#</th>
              <th>Người chơi</th>
              {columns.map(([label]) => (
                <th key={label} className="num">
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((u, i) => (
              <tr key={u.id} className={u.id === myId ? 'me' : ''}>
                <td className="rank">{i + 1}</td>
                <td>{u.name}</td>
                {columns.map(([label, value]) => (
                  <td key={label} className="num">
                    {value(u)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
