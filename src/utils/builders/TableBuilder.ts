/**
 * A color that can be applied to a table cell.
 */
export type TableColor =
  | 'red'
  | 'green'
  | 'yellow'
  | 'blue'
  | 'magenta'
  | 'cyan'
  | 'white'
  | 'gray'
  | 'bold_red'
  | 'bold_green'
  | 'bold_yellow'
  | 'bold_blue'
  | 'bold_magenta'
  | 'bold_cyan'
  | 'bold_white'
  | 'bold_gray';

const color_codes = {
  red: '\u001b[31m',
  green: '\u001b[32m',
  yellow: '\u001b[33m',
  blue: '\u001b[34m',
  magenta: '\u001b[35m',
  cyan: '\u001b[36m',
  white: '\u001b[37m',
  gray: '\u001b[30m',
  bold_red: '\u001b[1;31m',
  bold_green: '\u001b[1;32m',
  bold_yellow: '\u001b[1;33m',
  bold_blue: '\u001b[1;34m',
  bold_magenta: '\u001b[1;35m',
  bold_cyan: '\u001b[1;36m',
  bold_white: '\u001b[1;37m',
  bold_gray: '\u001b[1;30m',
};

const reset = '\u001b[0m';

const grapheme_segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

/**
 * Determines whether a character is rendered with the width of two cells.
 * @param code_point The code point of the character.
 */
function is_wide(code_point: number): boolean {
  return (
    code_point >= 0x1100 &&
    (code_point <= 0x115f ||
      code_point == 0x2329 ||
      code_point == 0x232a ||
      (code_point >= 0x2e80 && code_point <= 0xa4cf && code_point != 0x303f) ||
      (code_point >= 0xac00 && code_point <= 0xd7a3) ||
      (code_point >= 0xf900 && code_point <= 0xfaff) ||
      (code_point >= 0xfe10 && code_point <= 0xfe19) ||
      (code_point >= 0xfe30 && code_point <= 0xfe6f) ||
      (code_point >= 0xff00 && code_point <= 0xff60) ||
      (code_point >= 0xffe0 && code_point <= 0xffe6) ||
      (code_point >= 0x1f1e6 && code_point <= 0x1f1ff) ||
      (code_point >= 0x1f300 && code_point <= 0x1faff) ||
      (code_point >= 0x20000 && code_point <= 0x3fffd))
  );
}

/**
 * Determines whether a character does not take any horizontal space.
 * @param code_point The code point of the character.
 */
function is_zero_width(code_point: number): boolean {
  return (
    code_point == 0x200d ||
    (code_point >= 0x0300 && code_point <= 0x036f) ||
    (code_point >= 0x1ab0 && code_point <= 0x1aff) ||
    (code_point >= 0x1dc0 && code_point <= 0x1dff) ||
    (code_point >= 0x20d0 && code_point <= 0x20ff) ||
    (code_point >= 0xfe00 && code_point <= 0xfe0f) ||
    (code_point >= 0xfe20 && code_point <= 0xfe2f) ||
    (code_point >= 0xe0100 && code_point <= 0xe01ef)
  );
}

/**
 * Returns the display width of a grapheme.
 * @param grapheme The grapheme to measure.
 */
function grapheme_width(grapheme: string): number {
  const code_point = grapheme.codePointAt(0)!;
  if (is_zero_width(code_point)) return 0;
  return is_wide(code_point) || grapheme.includes('\ufe0f') || /\p{Emoji_Presentation}/u.test(grapheme) ? 2 : 1;
}

/**
 * Returns the display width of a string, accounting for wide and zero-width characters.
 * @param text The text to measure.
 */
function display_width(text: string): number {
  let width = 0;
  for (const { segment } of grapheme_segmenter.segment(text)) width += grapheme_width(segment);
  return width;
}

/**
 * Options to customize a table.
 */
export interface TableOptions {
  /**
   * The alignment of each column. Defaults to left.
   */
  align?: ('left' | 'right')[];

  /**
   * The color of each column.
   */
  colors?: (TableColor | undefined)[];

  /**
   * The color of each column, for each row.
   *
   * Takes precedence over `colors`.
   */
  row_colors?: (TableColor | undefined)[][];

  /**
   * The color of the header row.
   */
  header_color?: TableColor;
}

/**
 * Builds tables that can be displayed inside an ANSI code block.
 */
export class TableBuilder {
  private headers: string[] = [];
  private rows: string[][] = [];
  private options: TableOptions = {};

  /**
   * Sets the headers of the table.
   * @param headers The headers of the table.
   */
  setHeaders(headers: string[]): this {
    this.headers = headers;
    return this;
  }

  /**
   * Sets the rows of the table.
   * @param rows The rows of the table.
   */
  setRows(rows: string[][]): this {
    this.rows = rows;
    return this;
  }

  /**
   * Sets the options of the table.
   * @param options The options to customize the table.
   */
  setOptions(options: TableOptions): this {
    this.options = options;
    return this;
  }

  /**
   * Shortens a string to fit within a display width.
   * @param text The text to shorten.
   * @param max_width The maximum display width.
   */
  static truncate(text: string, max_width: number): string {
    if (display_width(text) <= max_width) return text;

    let result = '';
    let width = 0;

    for (const { segment } of grapheme_segmenter.segment(text)) {
      const segment_width = grapheme_width(segment);
      if (width + segment_width > max_width - 1) break;
      result += segment;
      width += segment_width;
    }

    return `${result}…`;
  }

  /**
   * Renders the table.
   */
  build(): string {
    const { align = [], colors = [], row_colors, header_color } = this.options;
    const column_count = Math.max(this.headers.length, ...this.rows.map((row) => row.length));
    const widths = Array.from({ length: column_count }, (_, index) =>
      Math.max(display_width(this.headers[index] ?? ''), ...this.rows.map((row) => display_width(row[index] ?? ''))),
    );

    const format_cell = (cell: string, index: number, color?: TableColor) => {
      const width = widths[index];
      const padding = ' '.repeat(Math.max(0, width - display_width(cell)));
      const padded = align[index] == 'right' ? padding + cell : cell + padding;
      return color ? `${color_codes[color]}${padded}${reset}` : padded;
    };

    const format_row = (cells: string[], is_header: boolean = false, row_index?: number) => {
      if (cells.length == 0) return '';

      const line_colors = is_header ? colors : (row_colors?.[row_index!] ?? colors);

      return cells
        .map((cell, index) =>
          format_cell(cell, index, is_header ? (header_color ?? line_colors[index]) : line_colors[index]),
        )
        .join(' | ')
        .trimEnd();
    };

    return [
      ...(this.headers.length > 0 ? [format_row(this.headers, true)] : []),
      ...this.rows.map((row, index) => format_row(row, false, index)),
    ].join('\n');
  }

  toString(): string {
    return this.build();
  }
}
