// Celdas de las hojas de sprites originales de gimnasiosbiodex.
window.BattleArt = {
  ART: {
    B001: { file: 'assets/bioformas/nimbel.webp', facing: 'right' },
    B023: { file: 'assets/bioformas/caelix.webp', facing: 'right' }
  },
  shouldFlip(nativeFacing, side) {
    return nativeFacing !== (side === 'player' ? 'right' : 'left');
  }
};
