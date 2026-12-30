export const POSTER_THEMES = {
  Pongal: ['#14532d', '#c2720a', '#fff0b3'],
  Diwali: ['#4a0a3d', '#b4380f', '#ffd166'],
  Christmas: ['#7a0f1f', '#0f5132', '#ffd76a'],
  'New Year': ['#171114', '#6d1736', '#f4c95d'],
  Classic: ['#1c1718', '#453a3d', '#e8a317'],
};

export function drawPoster(canvas, poster, logo) {
  const c = canvas.getContext('2d');
  const W = 1080;
  const H = 1350;
  const [from, to, accent] = POSTER_THEMES[poster.theme];
  const background = c.createLinearGradient(0, 0, W, H);
  background.addColorStop(0, from);
  background.addColorStop(1, to);
  c.fillStyle = background;
  c.fillRect(0, 0, W, H);
  c.fillStyle = 'rgba(255,255,255,.07)';
  for (let i = 0; i < 90; i++) {
    c.beginPath();
    c.arc((i * 397) % W, (i * 631) % H, 4 + (i % 9) * 5, 0, 7);
    c.fill();
  }
  c.strokeStyle = accent;
  c.lineWidth = 8;
  c.strokeRect(40, 40, W - 80, H - 80);
  c.textAlign = 'center';

  // Shrink long text until it fits inside the frame.
  const write = (text, y, size, color, weight = 700) => {
    let s = size;
    c.fillStyle = color;
    do {
      c.font = `${weight} ${s}px 'Bricolage Grotesque Variable', sans-serif`;
      s -= 4;
    } while (c.measureText(text).width > W - 160 && s > 20);
    c.fillText(text, W / 2, y);
  };

  if (logo) c.drawImage(logo, W / 2 - 70, 90, 140, (140 * logo.height) / logo.width);
  write(poster.headline, 370, 130, '#fff', 800);
  write(poster.offer, 640, 250, accent, 800);
  write(poster.product, 800, 66, '#fff');
  write(poster.validity, 920, 46, accent, 600);
  c.fillStyle = accent;
  c.fillRect(200, 1010, W - 400, 5);
  write(poster.shop, 1110, 70, '#fff', 800);
  write(poster.address, 1180, 36, '#fff', 400);
  write(poster.phone, 1240, 40, accent, 600);
}
