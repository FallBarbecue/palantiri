// Bellekteki anlık durum (HTTP ve Socket.io tarafı birlikte kullanır)
//   cevrimici: kullaniciId -> { socketId, odaId, susturuldu, sagir }
module.exports = {
  cevrimici: new Map(),
  SURUM: require('../package.json').version,
  BASLANGIC: Date.now(),
};
