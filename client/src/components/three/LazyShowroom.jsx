import { lazy, Suspense } from 'react';

const Showroom = lazy(() => import('./Showroom.jsx'));

export default function LazyShowroom() {
  return (
    <Suspense fallback={<div className="showroom" />}>
      <Showroom />
    </Suspense>
  );
}
