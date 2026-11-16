import { Fragment } from 'react'

export default function ShuffleHeadline({ text }) {
  const words = text.split('\n').flatMap((line, lineIndex) =>
    line.split(' ').map((word, positionInLine) => ({ word, lineIndex, positionInLine })),
  )

  const lettersBefore = (wordIndex) =>
    words.slice(0, wordIndex).reduce((total, item) => total + item.word.length, 0)

  return (
    <>
      <span className="sr-only">{text.replace('\n', ' ')}</span>
      <span aria-hidden="true">
        {words.map((item, wordIndex) => (
          <Fragment key={wordIndex}>
            {item.positionInLine === 0 && item.lineIndex > 0 && <br />}
            {item.positionInLine > 0 && ' '}
            <span className="shuffle-word">
              {Array.from(item.word).map((letter, letterPosition) => {
                const letterIndex = lettersBefore(wordIndex) + letterPosition
                return (
                  <span
                    key={letterPosition}
                    className="shuffle-letter"
                    data-side={letterIndex % 2 === 0 ? 'right' : 'left'}
                    style={{ '--letter-index': letterIndex }}
                  >
                    {letter}
                  </span>
                )
              })}
            </span>
          </Fragment>
        ))}
      </span>
    </>
  )
}
