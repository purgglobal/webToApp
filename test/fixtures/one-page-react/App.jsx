import React, { useState } from "react";
import "./styles.css";

export default function App() {
  const [count, setCount] = useState(0);
  return (
    <main className="page">
      <h1 className="title">Counter</h1>
      <button onClick={() => setCount(count + 1)}>Add</button>
    </main>
  );
}
