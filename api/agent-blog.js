const { handleAgentBlogRequest } = require('../lib/agent-blog-bridge.js');

module.exports = (req, res) => handleAgentBlogRequest(req, res);
