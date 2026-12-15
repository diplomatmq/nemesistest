export function normalizeCharacter(playerRow, saveRow) {
  let save = null;
  if (saveRow?.data) {
    try {
      const parsed = typeof saveRow.data === 'string' ? JSON.parse(saveRow.data) : saveRow.data;
      if (parsed && typeof parsed === 'object') save = parsed;
    } catch {
      save = null;
    }
  }
  const telegramId = Number(playerRow?.id);
  return {
    telegramId,
    name: playerRow?.name || save?.n || save?.name || `Игрок ${telegramId}`,
    username: playerRow?.username || null,
    className: playerRow?.cls || save?.cls || null,
    room: Number(playerRow?.room ?? save?.maxCleared ?? 0),
    level: Number(playerRow?.level ?? save?.level ?? 1),
    inventory: Array.isArray(save?.inv) ? save.inv : [],
    equipment: save?.eq && typeof save.eq === 'object' ? save.eq : {},
    stats: {
      hp: Number(save?.hp ?? 0),
      attack: Number(save?.atk ?? 0),
      defense: Number(save?.df ?? 0),
      wins: Number(playerRow?.wins ?? save?.wins ?? 0),
      kills: Number(playerRow?.kills ?? save?.kills ?? 0),
      bosses: Number(playerRow?.bosses ?? save?.bosses ?? 0),
    },
    revision: {
      saveTs: saveRow?.ts ?? null,
      playerUpdated: playerRow?.updated ?? null,
    },
  };
}

