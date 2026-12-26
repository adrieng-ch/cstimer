// For scripts that need one which loads after them, where an import would change the
// order or be circular. The later script adds itself; use these only inside functions.
export const late = {};
