// Tells the game roughly where the visitor is (about 10 km), for the weather. Netlify already
// knows this from the request; nothing is stored, and no other location service is asked.
const rough = (v) => (typeof v === 'number' ? Math.round(v * 10) / 10 : null);

export default (_request, context) =>
  new Response(JSON.stringify({ lat: rough(context.geo?.latitude), lon: rough(context.geo?.longitude) }), {
    headers: { 'content-type': 'application/json', 'cache-control': 'private, max-age=1800' },
  });

export const config = { path: '/geo' };
