export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate');
  try {
    const r = await fetch('https://min-api.cryptocompare.com/data/v2/news/?lang=EN');
    const data = await r.json();
    const items = (data && data.Data ? data.Data : []).slice(0, 12).map(n => ({
      id: n.id,
      title: n.title,
      body: (n.body || '').slice(0, 160),
      url: n.url,
      source: n.source_info?.name || n.source || 'Crypto News',
      published_on: n.published_on,
      categories: n.categories || 'BTC',
      imageurl: n.imageurl || ''
    }));
    return res.status(200).json({ ok: true, news: items });
  } catch (e) {
    return res.status(200).json({ ok: false, news: [] });
  }
}
