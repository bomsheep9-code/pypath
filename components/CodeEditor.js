"use client";

import { useRef } from "react";

export default function CodeEditor({ value = "", className = "", ...props }) {
  const numbers = useRef(null);
  const lineCount = value.split("\n").length;

  return (
    <div className="numberedCodeEditor">
      <div className="codeLineGutter" aria-hidden="true">
        <div ref={numbers} className="codeLineNumbers">
          {Array.from({ length: lineCount }, (_, index) => <div key={index}>{index + 1}</div>)}
        </div>
      </div>
      <textarea
        {...props}
        value={value}
        className={`codeEditor ${className}`.trim()}
        wrap="off"
        onScroll={(event) => {
          if (numbers.current) numbers.current.style.transform = `translateY(-${event.currentTarget.scrollTop}px)`;
          props.onScroll?.(event);
        }}
      />
    </div>
  );
}
