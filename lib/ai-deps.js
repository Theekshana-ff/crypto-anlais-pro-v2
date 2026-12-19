// Shared, replaceable dependencies. The tests swap these so no real network call is made.
module.exports = {
  fetch: (...a) => globalThis.fetch(...a),
  getNews: async () => require('../api/news.js').fetchLiveNews(),
  lcLoad: null,        // test hook: (style) => LangChain classes | null
  lcSplitter: null     // test hook: async () => RecursiveCharacterTextSplitter class | null
};
