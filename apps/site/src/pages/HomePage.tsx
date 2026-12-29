import { useState } from "react";
import { Closing } from "@/sections/Closing";
import { Connect } from "@/sections/Connect";
import { Hero } from "@/sections/Hero";
import { Philosophy } from "@/sections/Philosophy";
import { Problem } from "@/sections/Problem";
import { Showcase } from "@/sections/Showcase";
import { Statement } from "@/sections/Statement";
import { UseCases } from "@/sections/UseCases";
import { Workspace } from "@/sections/Workspace";

export function HomePage() {
  const [activeSlide, setActiveSlide] = useState(0);

  return (
    <>
      <Hero />
      <Problem />
      <Philosophy />
      <Workspace onSelectCapability={setActiveSlide} />
      <Showcase activeIndex={activeSlide} onIndexChange={setActiveSlide} />
      <Connect />
      <UseCases />
      <Statement />
      <Closing />
    </>
  );
}
