import { LogOut } from 'lucide-react';
import { SECTIONS } from '../../routes.js';
import { Avatar } from '../ui.jsx';

export default function Sidebar({ me, current, open, onClose, onLogout }) {
  return (
    <>
      {open && <button className="scrim" onClick={onClose} aria-label="Close menu" />}
      <aside className={`sidebar${open ? ' open' : ''}`}>
        <a className="brand" href="#/home" onClick={onClose}>
          <img src={me.shop.logo || '/icon.svg'} alt="" />
          <span>{me.shop.name}</span>
        </a>
        <nav>
          {SECTIONS.map((section) => {
            const routes = section.routes.filter((r) => r.roles.includes(me.user.role));
            if (!routes.length) return null;
            return (
              <div key={section.title} className="nav-group">
                <h4>{section.title}</h4>
                {routes.map(({ id, label, Icon }) => (
                  <a
                    key={id}
                    href={`#/${id}`}
                    onClick={onClose}
                    className={current === id ? 'on' : ''}
                    aria-current={current === id ? 'page' : undefined}
                  >
                    <Icon size={18} aria-hidden="true" />
                    {label}
                  </a>
                ))}
              </div>
            );
          })}
        </nav>
        <div className="who">
          <Avatar name={me.user.name} />
          <div>
            <b>{me.user.name}</b>
            <small>{me.user.role}</small>
          </div>
          <button className="icon" onClick={onLogout} aria-label="Sign out">
            <LogOut size={18} />
          </button>
        </div>
      </aside>
    </>
  );
}
