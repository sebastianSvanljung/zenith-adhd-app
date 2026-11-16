import { Fragment } from 'react'

export default function FoldHeadline({ text }) {
  const words = text.split('\n').flatMap((line, lineIndex) =>
    line.split(' ').map((word, positionInLine) => ({ word, lineIndex, positionInLine })),
  )

  return words.map((item, index) => (
    <Fragment key={index}>
      {item.positionInLine === 0 && item.lineIndex > 0 && <br />}
      {item.positionInLine > 0 && ' '}
      <span className="fold-word" style={{ '--word-index': index }}>{item.word}</span>
    </Fragment>
  ))
}
