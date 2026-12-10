// Pages in the editor (PRD: Pages in the editor): page breaks as decorations, page position, paper size, zoom.
export { createPagination, type Pagination, type PaginationCache, type PageBreak } from './pagination';
export { pagesPlugin, pageStatus, type PagesHost, type PageStatus } from './plugin';
export { attachPages, activePages, type Pages } from './attach';
export { PAPER_SETTING, ZOOM_SETTING, PAPERS, PAPER_LABELS, ZOOM_LEVELS, isPaper, isZoom, stepZoom } from './settings';
