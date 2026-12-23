const PATHS = {
  search: "M11 4a7 7 0 100 14 7 7 0 000-14zM16.5 16.5L21 21",
  heart: "M12 20S4 15 4 9.2C4 6.3 6.2 4.5 8.4 4.5c1.6 0 2.9.9 3.6 2.2.7-1.3 2-2.2 3.6-2.2 2.2 0 4.4 1.8 4.4 4.7C20 15 12 20 12 20z",
  bag: "M5 8h14l1 12H4zM8.5 8V7a3.5 3.5 0 017 0v1",
  left: "M15 5l-7 7 7 7",
  right: "M9 5l7 7-7 7",
  close: "M6 6l12 12M18 6L6 18",
  home: "M4 11l8-7 8 7v9h-5v-6H9v6H4z",
  menu: "M4 7h16M4 12h16M4 17h16",
  truck: "M3 7h11v9H3zM14 10h4l3 3v3h-7zM7 19a2 2 0 100-4 2 2 0 000 4zM17 19a2 2 0 100-4 2 2 0 000 4z",
  store: "M12 21s7-6 7-11.5A7 7 0 005 9.5C5 15 12 21 12 21zM12 12a2.5 2.5 0 100-5 2.5 2.5 0 000 5z",
  exchange: "M4 9h13l-3-3M20 15H7l3 3",
  wallet: "M4 7h16v11H4zM4 11h16M8 15h3",
  grid: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z",
  check: "M5 12l5 5 9-10",
  filter: "M4 6h16M7 12h10M10 18h4",
  trash: "M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13",
  user: "M12 12a4 4 0 100-8 4 4 0 000 8zM4.5 20c.8-4 3.8-6 7.5-6s6.7 2 7.5 6",
  send: "M21 4L3 11l6 2 2 6 3-4 5 4z",
  info: "M12 4a8 8 0 100 16 8 8 0 000-16zM12 11v5M12 8v.01",
  ruler: "M4 8h16v8H4zM8 8v3M12 8v4M16 8v3",
  phone: "M6 4h4l1.5 4.5-2 1.5a11 11 0 004.5 4.5l1.5-2 4.5 1.5v4c0 1-1 2-2 2C11 20 4 13 4 6c0-1 1-2 2-2z",
  gift: "M4 9h16v4H4zM5 13h14v7H5zM12 9v11M12 9C9 9 7 7.5 8 5.5S12 6 12 9c0-3 3-5.5 4-3.5S15 9 12 9z",
  tag: "M4 4h8l8 8-8 8-8-8zM8 8h.01",
  users: "M9 5a3.5 3.5 0 100 7 3.5 3.5 0 000-7zM3 20c.5-4 3-5.5 6-5.5s5.5 1.5 6 5.5M16 5.5a3.2 3.2 0 010 6.2M18 15c1.8.7 2.8 2.3 3 5",
  box: "M4 9l1.5-5h13L20 9M5 9v11h14V9M4 9h16M10 20v-6h4v6",
  megaphone: "M4 10v4h3l8 4V6l-8 4zM18.5 9.5c1 1.5 1 3.5 0 5",
  sliders: "M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4",
  image: "M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15 9h.01",
  receive: "M12 4v10M8 10l4 4 4-4M4 16v4h16v-4",
  list: "M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01",
  message: "M4 5h16v11H10l-4 4v-4H4z",
  chart: "M4 20h16M7 20v-7M12 20V6M17 20v-10",
  clock: "M12 4a8 8 0 100 16 8 8 0 000-16zM12 8v4l3 2",
  bell: "M6 16V11a6 6 0 0112 0v5l1.5 2h-15zM10 20.5h4",
  download: "M12 4v10M8 10l4 4 4-4M4 18h16",
  plus: "M12 5v14M5 12h14",
} as const;

export type IconName = keyof typeof PATHS;

export const Icon = ({ name }: { name: IconName }) => (
  <svg className="icon" viewBox="0 0 24 24" aria-hidden="true"><path d={PATHS[name]} /></svg>
);
