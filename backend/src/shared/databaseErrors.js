// PostgreSQL text cannot hold a NUL character (SQLSTATE 22021). Such input is a
// malformed request, not a server failure.
function isInvalidTextError(error) {
  const cause = error?.meta?.driverAdapterError?.cause;
  return (cause?.originalCode ?? cause?.code ?? error?.code) === "22021";
}

// Prisma passes % and _ to LIKE unescaped, so a search for "100%" would match
// everything. Escaping keeps user text literal.
const literalSearch = (text) => text.replace(/[\\%_]/g, "\\$&");

module.exports = { isInvalidTextError, literalSearch };
