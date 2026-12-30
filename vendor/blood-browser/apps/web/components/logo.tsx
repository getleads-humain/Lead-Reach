/** The Context.dev logo as the brand files draw it, black or white with the theme, then the product's name. */
export function Logo() {
  return (
    <>
      <img className="on-light" src="/brand/context-dev-logo-red-black.svg" alt="Context.dev" width={137} height={24} />
      <img className="on-dark" src="/brand/context-dev-logo-red-white.svg" alt="Context.dev" width={137} height={24} />
    </>
  );
}
