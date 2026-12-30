import { useState } from 'react';
import { api } from '../../lib/api.js';
import { run } from '../../lib/toast.js';

export default function CustomerFinder({ onPick }) {
  const [text, setText] = useState('');
  const [matches, setMatches] = useState([]);
  const find = async (value) => {
    setText(value);
    if (value.trim().length < 3) return setMatches([]);
    return run(async () => setMatches((await api('/customers?search=' + encodeURIComponent(value))).slice(0, 5)));
  };
  return (
    <div className="finder">
      <label>
        Customer
        <input value={text} onChange={(e) => find(e.target.value)} placeholder="Mobile or name" />
      </label>
      {matches.length > 0 && (
        <div className="finder-list">
          {matches.map((c) => (
            <button key={c.id} onClick={() => onPick(c)}>
              <span>
                {c.name} <small>{c.phone}</small>
              </span>
              <b>{c.points} pts</b>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
