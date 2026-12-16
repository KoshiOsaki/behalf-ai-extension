// Meet の字幕テキストを整える。
//
// 2026-12-03 ごろから、Meet の日本語字幕に音声認識モデルの内部トークン
// （SentencePiece のサブワード）がそのまま混ざるようになった。
// 例: 「▁はい ▁ok ▁です ▁s d g s ▁の ▁モデル の方が可視化できる」
//   - 「▁」(U+2581) は「ここから新しい単語」を表す区切り記号
//   - 記号の無い断片（「s」「d」「チ」など）は直前の単語の続き
// Meet 自身の字幕表示にも「__最終 __的」のように出ており、Meet 側の不具合。
// 拡張では表示を直せないので、取り込むテキストだけを人が読める形に戻す。

const WORD_BOUNDARY = "▁";

// 「▁」で始まるトークンが連なる区間。▁ の無い断片は、3文字以下の断片だけを挟んで
// 後ろにまだ ▁ トークンが続く場合は区間に含める（長い断片は Meet が確定させた
// 通常の字幕テキストなので、空白を詰めずに残す）。最後の ▁ トークンの後ろは、直後の断片1つだけを含める
// （「▁か ヶ月」のような続きの断片のことも、「▁モデル の方が…」のように
// 通常の字幕テキストが始まることもあるが、日本語ならどちらも詰めて読める）。
const TOKENIZED_RUN =
  /▁\S*(?:\s+(?:▁\S*|[^\s▁]{1,3}(?=(?:\s+[^\s▁]{1,3})*\s+▁)))*(?:\s+[^\s▁]+)?/g;

const ASCII_WORD_CHAR = /[A-Za-z0-9]/;

// 区間を SentencePiece の規則で戻す: 空白を捨て、▁ を単語の区切りにする。
// 日本語では単語の間に空白を入れないので、英数字どうしの間だけ空白を残す。
const decodeRun = (run: string): string => {
  const words = run
    .replace(/\s+/g, "")
    .split(WORD_BOUNDARY)
    .filter(Boolean);

  return words.reduce((acc, word) => {
    if (!acc) return word;
    const needsSpace =
      ASCII_WORD_CHAR.test(acc[acc.length - 1]) && ASCII_WORD_CHAR.test(word[0]);
    return acc + (needsSpace ? " " : "") + word;
  }, "");
};

export const normalizeCaptionText = (text: string): string => {
  if (!text.includes(WORD_BOUNDARY)) return text;

  return text
    .replace(TOKENIZED_RUN, (run) => decodeRun(run))
    .replace(/▁/g, "")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
};
