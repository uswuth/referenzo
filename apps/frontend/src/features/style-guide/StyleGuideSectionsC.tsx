import { Check, ChevronDown, Command as CommandIcon, Layers, LayoutGrid, Plus, Settings, Sparkles, X } from "lucide-react";
import { useRef, useState } from "react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Progress } from "@/components/ui/progress";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Flip, gsap, shouldReduceMotion, useGSAP } from "@/lib/motion";
import { useAppearanceStore } from "@/store/useAppearanceStore";

export function StyleGuideSectionsC() {
  const { density, setDensity, reducedMotion } = useAppearanceStore();
  const [sliderValue, setSliderValue] = useState([68]);
  const [switchChecked, setSwitchChecked] = useState(true);
  const [checkboxChecked, setCheckboxChecked] = useState(true);
  const [expandedCard, setExpandedCard] = useState(false);
  const [staggerTick, setStaggerTick] = useState(0);

  const motionScopeRef = useRef<HTMLDivElement>(null);
  const expandBoxRef = useRef<HTMLDivElement>(null);

  // GSAP Stagger Demo
  useGSAP(
    () => {
      if (staggerTick === 0 || shouldReduceMotion()) {
        return;
      }
      gsap.fromTo(
        ".rfz-stagger-item",
        { opacity: 0, y: 12 },
        { opacity: 1, y: 0, duration: 0.28, stagger: 0.055, ease: "power3.out", overwrite: "auto" },
      );
    },
    { scope: motionScopeRef, dependencies: [staggerTick] },
  );

  // GSAP Flip Layout Transition Demo
  const toggleLayoutExpand = () => {
    const el = expandBoxRef.current;
    if (!el || shouldReduceMotion()) {
      setExpandedCard((prev) => !prev);
      return;
    }
    const state = Flip.getState(el);
    setExpandedCard((prev) => !prev);
    requestAnimationFrame(() => {
      Flip.from(state, { duration: 0.28, ease: "power2.out" });
    });
  };

  return (
    <TooltipProvider delayDuration={180}>
      <Separator />

      {/* SECTION 09 — COMPONENT GALLERY */}
      <section id="sec-09" className="rfz-reveal py-16 space-y-8">
        <div className="flex flex-wrap items-baseline justify-between gap-4">
          <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-[var(--rfz-fg-muted)]">
            09 / Component Gallery
          </span>
          <span className="font-mono text-xs text-[var(--rfz-fg-subtle)]">
            Reusable Radix + shadcn primitives styled with --rfz-*
          </span>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          {/* Buttons, Icon Buttons & Badges */}
          <div className="rfz-panel space-y-4">
            <h3 className="text-xs font-mono uppercase tracking-wider text-[var(--rfz-fg-muted)]">
              Actions, Icon Buttons &amp; Badges
            </h3>
            <div className="flex flex-wrap items-center gap-2">
              <Button>Primary</Button>
              <Button variant="secondary">Secondary</Button>
              <Button variant="outline">Outline</Button>
              <Button variant="ghost">Ghost</Button>
              <Button variant="destructive">Destructive</Button>
              <Button disabled>Disabled</Button>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button size="icon" variant="secondary" aria-label="Workspace settings">
                    <Settings className="h-4 w-4" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Tooltip with Mica surface</TooltipContent>
              </Tooltip>
              <Button size="icon" aria-label="Add node">
                <Plus className="h-4 w-4" />
              </Button>
            </div>
            <div className="flex flex-wrap gap-2">
              <Badge>Default</Badge>
              <Badge variant="info">Inherited</Badge>
              <Badge variant="success">Verified</Badge>
              <Badge variant="warning">Overridden</Badge>
              <Badge variant="destructive">Violation</Badge>
            </div>
          </div>

          {/* Inputs, Textarea & Select */}
          <div className="rfz-panel space-y-3">
            <h3 className="text-xs font-mono uppercase tracking-wider text-[var(--rfz-fg-muted)]">
              Inputs, Textarea &amp; Select
            </h3>
            <div className="grid gap-2.5 sm:grid-cols-2">
              <Input placeholder="Node ref (e.g. ui.button)" />
              <Select defaultValue="standard">
                <SelectTrigger aria-label="Context profile">
                  <SelectValue placeholder="Select profile" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="compact">Compact Profile</SelectItem>
                  <SelectItem value="standard">Standard Profile</SelectItem>
                  <SelectItem value="full">Full Subtree</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Textarea placeholder="Define behavioral constraints and workflow expectations…" />
          </div>

          {/* Selection Controls, Slider, Progress & Avatar */}
          <div className="rfz-panel space-y-4">
            <h3 className="text-xs font-mono uppercase tracking-wider text-[var(--rfz-fg-muted)]">
              Selection Controls, Progress &amp; Avatars
            </h3>
            <div className="flex flex-wrap items-center gap-6">
              <label className="flex cursor-pointer items-center gap-2 text-xs text-[var(--rfz-fg)]">
                <Checkbox
                  checked={checkboxChecked}
                  onCheckedChange={(v) => setCheckboxChecked(Boolean(v))}
                />
                Inherit parent rules
              </label>
              <label className="flex cursor-pointer items-center gap-2 text-xs text-[var(--rfz-fg)]">
                <Switch checked={switchChecked} onCheckedChange={setSwitchChecked} />
                Snapshot lock
              </label>
            </div>

            <RadioGroup defaultValue="depth-1" className="flex flex-wrap gap-5">
              <label className="flex cursor-pointer items-center gap-2 text-xs text-[var(--rfz-fg-secondary)]">
                <RadioGroupItem value="depth-1" /> Override depth = 1
              </label>
              <label className="flex cursor-pointer items-center gap-2 text-xs text-[var(--rfz-fg-secondary)]">
                <RadioGroupItem value="depth-all" /> Override all ancestors
              </label>
            </RadioGroup>

            <div className="space-y-2">
              <div className="flex justify-between font-mono text-[11px] text-[var(--rfz-fg-muted)]">
                <span>Token Budget Allocation</span>
                <span>{sliderValue[0]}%</span>
              </div>
              <Slider value={sliderValue} onValueChange={setSliderValue} max={100} step={1} />
              <Progress value={sliderValue[0]} />
            </div>

            <div className="flex items-center gap-3">
              <Avatar>
                <AvatarFallback>RF</AvatarFallback>
              </Avatar>
              <Avatar>
                <AvatarFallback>AI</AvatarFallback>
              </Avatar>
              <span className="text-xs text-[var(--rfz-fg-muted)]">
                Active collaborators &amp; connected MCP harnesses
              </span>
            </div>
          </div>

          {/* Overlays: Tabs, Popover, Dropdown, Dialog & Command */}
          <div className="rfz-panel space-y-4">
            <h3 className="text-xs font-mono uppercase tracking-wider text-[var(--rfz-fg-muted)]">
              Tabs, Popovers, Dropdowns, Dialog &amp; Command
            </h3>

            <Tabs defaultValue="constraints">
              <TabsList>
                <TabsTrigger value="constraints">Constraints</TabsTrigger>
                <TabsTrigger value="workflow">Workflow</TabsTrigger>
                <TabsTrigger value="refs">References</TabsTrigger>
              </TabsList>
              <TabsContent value="constraints" className="text-xs text-[var(--rfz-fg-muted)]">
                Active rulebook resolves 4 inherited and 2 local constraints.
              </TabsContent>
              <TabsContent value="workflow" className="text-xs text-[var(--rfz-fg-muted)]">
                Step-by-step execution guidance delivered to MCP clients.
              </TabsContent>
              <TabsContent value="refs" className="text-xs text-[var(--rfz-fg-muted)]">
                3 attached assets: palette, typography scale, and Lottie preview.
              </TabsContent>
            </Tabs>

            <div className="flex flex-wrap gap-2">
              <Popover>
                <PopoverTrigger asChild>
                  <Button size="sm" variant="secondary">Open Popover</Button>
                </PopoverTrigger>
                <PopoverContent className="text-xs space-y-1.5">
                  <p className="font-semibold text-[var(--rfz-fg)]">Context Reference ID</p>
                  <p className="font-mono text-[var(--rfz-primary)]">rfz_snap_01J9X7K2</p>
                  <p className="text-[var(--rfz-fg-muted)]">Uses Mica floating surface when enabled.</p>
                </PopoverContent>
              </Popover>

              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button size="sm" variant="secondary">
                    Actions <ChevronDown className="h-3.5 w-3.5" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent>
                  <DropdownMenuItem>Mint Live Reference</DropdownMenuItem>
                  <DropdownMenuItem>Freeze Snapshot</DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem className="text-[var(--rfz-destructive)]">
                    Detach Override
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>

              <Dialog>
                <DialogTrigger asChild>
                  <Button size="sm" variant="outline">Open Dialog</Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Override Ancestor Constraint</DialogTitle>
                    <DialogDescription>
                      Configure how many parent levels this /override rule suppresses.
                    </DialogDescription>
                  </DialogHeader>
                  <Input defaultValue="depth: 1 — Replace spacing rule locally" />
                </DialogContent>
              </Dialog>
            </div>

            <Command>
              <CommandInput placeholder="Type a command or jump to node…" />
              <CommandList>
                <CommandEmpty>No matching context nodes.</CommandEmpty>
                <CommandItem>
                  <span className="flex items-center gap-2">
                    <CommandIcon className="h-3 w-3 text-[var(--rfz-primary)]" />
                    design-system / color-tokens
                  </span>
                  <span className="font-mono text-[10px] text-[var(--rfz-fg-subtle)]">⌘K</span>
                </CommandItem>
                <CommandItem>
                  <span className="flex items-center gap-2">
                    <Sparkles className="h-3 w-3 text-[var(--rfz-info)]" />
                    context-packs / mint-snapshot
                  </span>
                  <span className="font-mono text-[10px] text-[var(--rfz-fg-subtle)]">⌘M</span>
                </CommandItem>
              </CommandList>
            </Command>
          </div>
        </div>

        {/* Table Specimen */}
        <div className="rfz-panel overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--rfz-border)] font-mono uppercase text-[var(--rfz-fg-muted)]">
              <tr>
                <th className="py-2 pr-4">Node Ref</th>
                <th className="py-2 pr-4">Constraint Origin</th>
                <th className="py-2 pr-4">Status</th>
                <th className="py-2 text-right">Est. Tokens</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--rfz-border-subtle)] text-[var(--rfz-fg-secondary)]">
              <tr className="h-[var(--rfz-row-height)]">
                <td className="pr-4 font-mono text-[var(--rfz-fg)]">root.architecture</td>
                <td className="pr-4">Local</td>
                <td className="pr-4"><Badge variant="success">Active</Badge></td>
                <td className="text-right font-mono">420</td>
              </tr>
              <tr className="h-[var(--rfz-row-height)]">
                <td className="pr-4 font-mono text-[var(--rfz-fg)]">ui.tokens.mica</td>
                <td className="pr-4">Inherited (depth 1)</td>
                <td className="pr-4"><Badge variant="info">Inherited</Badge></td>
                <td className="text-right font-mono">310</td>
              </tr>
              <tr className="h-[var(--rfz-row-height)]">
                <td className="pr-4 font-mono text-[var(--rfz-fg)]">ui.density.lyra</td>
                <td className="pr-4">/override depth=1</td>
                <td className="pr-4"><Badge variant="warning">Overridden</Badge></td>
                <td className="text-right font-mono">195</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <Separator />

      {/* SECTION 10 — MOTION & INTERACTION */}
      <section id="sec-10" ref={motionScopeRef} className="rfz-reveal py-16 space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-[var(--rfz-fg-muted)]">
              10 / Motion &amp; Interaction (GSAP)
            </span>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight text-[var(--rfz-fg)]">
              Spatially Continuous Transitions
            </h2>
          </div>
          <Badge variant={reducedMotion ? "warning" : "success"}>
            {reducedMotion ? "Reduced Motion Active" : "GSAP Motion Enabled"}
          </Badge>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <div className="rfz-panel space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-[var(--rfz-fg)]">
                Staggered Pipeline Entrance
              </span>
              <Button size="sm" variant="secondary" onClick={() => setStaggerTick((t) => t + 1)}>
                Replay Stagger
              </Button>
            </div>
            <div className="space-y-2">
              {["1. Resolve ancestor chain", "2. Apply /override depth", "3. Attach design assets", "4. Emit MCP payload"].map(
                (label) => (
                  <div
                    key={label}
                    className="rfz-stagger-item rounded-[var(--rfz-radius-sm)] border border-[var(--rfz-border)] bg-[var(--rfz-surface-secondary)] px-3 py-2 font-mono text-xs text-[var(--rfz-fg-secondary)]"
                  >
                    {label}
                  </div>
                ),
              )}
            </div>
          </div>

          <div className="rfz-panel space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-[var(--rfz-fg)]">
                GSAP Flip Layout Reflow
              </span>
              <Button size="sm" variant="secondary" onClick={toggleLayoutExpand}>
                {expandedCard ? "Collapse" : "Expand"} Inspector
              </Button>
            </div>
            <div
              ref={expandBoxRef}
              className={`rounded-[var(--rfz-radius-md)] border border-[var(--rfz-border-strong)] bg-[var(--rfz-surface-elevated)] p-4 ${
                expandedCard ? "min-h-36" : "min-h-20"
              }`}
            >
              <p className="text-xs font-medium text-[var(--rfz-fg)]">
                Contextual Node Drawer ({expandedCard ? "Expanded" : "Compact"})
              </p>
              {expandedCard ? (
                <p className="mt-2 text-xs leading-relaxed text-[var(--rfz-fg-muted)]">
                  GSAP Flip captures bounding geometry before state change and animates layout
                  reflow smoothly—skipping motion automatically when Reduced Motion is enabled.
                </p>
              ) : null}
            </div>
          </div>
        </div>
      </section>

      <Separator />

      {/* SECTION 11 — LAYOUT DENSITY COMPARISON */}
      <section id="sec-11" className="rfz-reveal py-16 space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-[var(--rfz-fg-muted)]">
              11 / Layout Density Comparison
            </span>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight text-[var(--rfz-fg)]">
              Comfortable vs. Compact
            </h2>
          </div>

          <div className="inline-flex rounded-[var(--rfz-radius-md)] border border-[var(--rfz-border)] bg-[var(--rfz-surface-secondary)] p-1">
            <Button
              size="sm"
              variant={density === "mira" ? "default" : "ghost"}
              onClick={() => setDensity("mira")}
            >
              <LayoutGrid className="h-3.5 w-3.5" /> Comfortable
            </Button>
            <Button
              size="sm"
              variant={density === "lyra" ? "default" : "ghost"}
              onClick={() => setDensity("lyra")}
            >
              <Layers className="h-3.5 w-3.5" /> Compact
            </Button>
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <div data-density="mira" className="rounded-[var(--rfz-radius-lg)] border border-[var(--rfz-border)] bg-[var(--rfz-surface-workspace)] p-4">
            <div className="mb-3 flex items-center justify-between font-mono text-[11px] text-[var(--rfz-fg-muted)]">
              <span>MIRA · Separated Panels</span>
              <span>gap: 16px · radius: 12px</span>
            </div>
            <div className="grid grid-cols-2 gap-[var(--rfz-panel-gap)]">
              <div className="rfz-panel text-xs">Navigation Tree</div>
              <div className="rfz-panel text-xs">Node Inspector</div>
            </div>
          </div>

          <div data-density="lyra" className="rounded-[var(--rfz-radius-lg)] border border-[var(--rfz-border)] bg-[var(--rfz-surface-workspace)] p-4">
            <div className="mb-3 flex items-center justify-between font-mono text-[11px] text-[var(--rfz-fg-muted)]">
              <span>LYRA · Integrated Panes</span>
              <span>gap: 0px · radius: 0px</span>
            </div>
            <div className="grid grid-cols-2 gap-[var(--rfz-panel-gap)]">
              <div className="rfz-panel border-r-0 text-xs">Navigation Tree</div>
              <div className="rfz-panel text-xs">Node Inspector</div>
            </div>
          </div>
        </div>
      </section>

      <Separator />

      {/* SECTION 12 — DESIGN PRINCIPLES & DO / DON'T GUIDELINES */}
      <section id="sec-12" className="rfz-reveal py-16 space-y-8">
        <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-[var(--rfz-fg-muted)]">
          12 / Usage Guidelines (Do &amp; Don&apos;t)
        </span>

        <div className="grid gap-6 md:grid-cols-2">
          <div className="rfz-panel space-y-3 border-[var(--rfz-success)]/35">
            <div className="flex items-center gap-2 text-sm font-semibold text-[var(--rfz-success)]">
              <Check className="h-4 w-4" /> DO — Semantic Layering &amp; Restraint
            </div>
            <ul className="space-y-2 text-xs text-[var(--rfz-fg-secondary)]">
              <li>• Resolve every color, radius, and spacing value through <code>--rfz-*</code> tokens.</li>
              <li>• Apply Mica blur only to floating/workspace chrome, keeping prose opaque.</li>
              <li>• Maintain one primary action per panel; pair with ghost or secondary actions.</li>
            </ul>
          </div>

          <div className="rfz-panel space-y-3 border-[var(--rfz-destructive)]/35">
            <div className="flex items-center gap-2 text-sm font-semibold text-[var(--rfz-destructive)]">
              <X className="h-4 w-4" /> DON&apos;T — Hardcoded Styles &amp; Visual Noise
            </div>
            <ul className="space-y-2 text-xs text-[var(--rfz-fg-secondary)]">
              <li>• Never hardcode hex colors or raw Tailwind slate/zinc palette classes in features.</li>
              <li>• Never scale the entire UI via CSS <code>zoom</code>/<code>transform</code> for Compact mode.</li>
              <li>• Never run continuous GSAP animations when <code>reducedMotion</code> is enabled.</li>
            </ul>
          </div>
        </div>
      </section>
    </TooltipProvider>
  );
}
