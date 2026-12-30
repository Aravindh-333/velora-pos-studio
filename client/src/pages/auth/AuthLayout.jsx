import { ArrowLeft } from 'lucide-react';
import Showroom from '../../components/three/LazyShowroom.jsx';

export default function AuthLayout({ title, subtitle, children }) {
  return (
    <div className="auth">
      <div className="auth-art">
        <a href="#/welcome">
          <ArrowLeft size={17} /> Back
        </a>
        <Showroom />
        <p>Drag the rail to turn it.</p>
      </div>
      <div className="auth-side">
        <div className="auth-card">
          <img src="/icon.svg" alt="" />
          <h1>{title}</h1>
          {subtitle && <p>{subtitle}</p>}
          {children}
        </div>
      </div>
    </div>
  );
}
