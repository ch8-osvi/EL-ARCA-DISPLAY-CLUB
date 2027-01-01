import Game from "./Game";
export const metadata = {
  title: "EL ARCA TYCOON",
  description: "Tu tienda en Cienfuegos",
  manifest: null,
  appleWebApp: null,
  icons: { icon: "/elarcagame/coin.webp" },
  robots: { index: false },
};
export default function Page() {
  return <Game />;
}
