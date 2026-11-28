const topMembers = require('./top-members');
const topServers = require('./top-servers');
const topText = require('./top-text');
const panel = require('./panel');
const searchMember = require('./search-member');
const add = require('./add');
const remove = require('./remove');
const list = require('./list');
const block = require('./block');
const unblock = require('./unblock');
const listblock = require('./listblock');

module.exports = [
  topMembers, topServers, topText,
  panel, searchMember,
  add, remove, list,
  block, unblock, listblock,
];
