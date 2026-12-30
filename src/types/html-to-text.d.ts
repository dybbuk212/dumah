declare module "html-to-text" {
  export type HtmlToTextOptions = {
    wordwrap?: number | false;
    selectors?: Array<{
      selector: string;
      format?: string;
      options?: Record<string, unknown>;
    }>;
    [key: string]: unknown;
  };
  export function convert(html: string, options?: HtmlToTextOptions): string;
}
