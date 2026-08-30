/**
 * Define quais cliques em <a> devem disparar os indicadores de navegação
 * (TopLoader e PageLoading).
 *
 * Exclui: links externos, âncoras (#), mailto/tel, download e target="_blank".
 */
export const shouldTrackLink = (anchor: HTMLAnchorElement) => {
  const href = anchor.getAttribute("href") || "";
  if (!href || href.startsWith("#")) return false;
  if (
    href.startsWith("http://") ||
    href.startsWith("https://") ||
    href.startsWith("//")
  )
    return false;
  if (href.startsWith("mailto:") || href.startsWith("tel:")) return false;
  if (anchor.hasAttribute("download")) return false;
  if (anchor.target === "_blank") return false;
  return true;
};
