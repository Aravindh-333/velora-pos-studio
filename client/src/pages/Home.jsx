import { rupees } from '../lib/format.js';
import { useData } from '../lib/hooks.js';
import { Tilt } from '../components/ui.jsx';
import { routesFor } from '../routes.js';

const greeting = () => {
  const hour = new Date().getHours();
  return hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
};

function TodayStrip() {
  const [data] = useData('/dashboard', null);
  if (!data) return null;
  const { today, low } = data;
  return (
    <>
      <dl className="today">
        {[
          ['Sales today', rupees(today.net)],
          ['Bills', today.bills],
          ['Pieces sold', today.units],
          ['New customers', today.new_customers],
        ].map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {low.length > 0 && (
        <div className="panel low-strip">
          <h3>Running low</h3>
          <ul>
            {low.map((item, i) => (
              <li key={i}>
                {item.name} {item.size} {item.color} <b>{item.stock} left</b>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}

export default function Home({ me }) {
  const tiles = routesFor(me.user.role).filter((r) => r.id !== 'home');
  const manager = ['owner', 'manager'].includes(me.user.role);
  return (
    <section className="page">
      <div className="home-hero">
        <h1>
          {greeting()}, {me.user.name}
        </h1>
        <p>{me.shop.name} is ready. What would you like to do?</p>
      </div>
      {manager && <TodayStrip />}
      <div className="tiles">
        {tiles.map(({ id, label, blurb, Icon }, i) => (
          <Tilt as="a" key={id} href={`#/${id}`} className={`tile tone-${i % 5}`}>
            <span className="tile-icon">
              <Icon size={26} aria-hidden="true" />
            </span>
            <b>{label}</b>
            <span>{blurb}</span>
          </Tilt>
        ))}
      </div>
    </section>
  );
}
