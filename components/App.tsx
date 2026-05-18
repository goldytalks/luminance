"use client";

import dynamic from "next/dynamic";

// Both children must mount only on the client. Three.js, the WebGL context,
// and localStorage all require window/document.
const Scene = dynamic(() => import("./Scene"), { ssr: false });
const Overlay = dynamic(() => import("./Overlay"), { ssr: false });

export default function App() {
  return (
    <>
      <Scene />
      <Overlay />
    </>
  );
}
