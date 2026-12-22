/** Small one-colour icons for the square buttons. */
const icon = (d: string) => () => (
  <svg viewBox="0 0 13 11" width="26" height="22" shapeRendering="crispEdges" aria-hidden><path fill="currentColor" d={d} /></svg>
);
/** An open book. */
export const BookIcon = icon('M1 1h4v1H2v6h4V3h1v5h4V2H8V1h4v8H7v1H6V9H1zM5 2h1v1H5zM7 2h1v1H7zM3 3h2v1H3zM8 3h2v1H8zM3 5h2v1H3zM8 5h2v1H8z');
/** A banner on a pole, for the friends board. */
export const BannerIcon = icon('M2 0h1v11H2zM3 1h8v1h-1v1H9v1h1v1h1v1H3z');
