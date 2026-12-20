export function formatProfileSelections(value: unknown): string {
  let selections: unknown = value;
  if (typeof value === "string" && value.startsWith("[")) {
    selections = JSON.parse(value) as unknown;
  }
  if (Array.isArray(selections)) {
    return selections.filter((selection): selection is string => typeof selection === "string").join(" · ");
  }
  return typeof selections === "string" ? selections : "";
}

export function firstProfileSelection(value: unknown): string {
  let selections: unknown = value;
  if (typeof value === "string" && value.startsWith("[")) {
    selections = JSON.parse(value) as unknown;
  }
  if (Array.isArray(selections)) {
    return selections.find((selection): selection is string => typeof selection === "string") ?? "";
  }
  return typeof selections === "string" ? selections : "";
}

export function toBrowseProfile(id: string, profile: Record<string, unknown>, registeredAt: string) {
  const text = (value: unknown) => typeof value === "string" ? value : "";
  const list = (value: unknown) => Array.isArray(value) ? value.filter((item): item is string => typeof item === "string" && item.length > 0) : [];
  const selections = (value: unknown) => typeof value === "string" ? [value].filter(Boolean) : list(value);
  const role = text(profile.role);
  const age = text(profile.age);
  const locations = selections(profile.locations).length ? selections(profile.locations) : selections(profile.location);
  const jobs = selections(profile.job);
  const industries = selections(profile.industry);
  const schools = selections(profile.schools).length ? selections(profile.schools) : selections(profile.school);
  const photos = list(profile.photos);
  return {
    id,
    image: photos[0] ?? "",
    name: text(profile.nickname) || "익명의 인연",
    meta: [role, age].filter(Boolean).join(" · "),
    tags: [text(profile.mbti), industries[0] ?? jobs[0] ?? "", locations.join(" · ")],
    emojis: list(profile.emojis),
    bio: text(profile.bio),
    registeredAt,
    attributes: {
      height: text(profile.height),
      weight: text(profile.weight),
      body: text(profile.body),
      personality: list(profile.personality),
      locations,
      job: jobs,
      industry: industries,
      education: text(profile.education),
      schools,
      relocation: text(profile.relocation),
      income: text(profile.income),
      worth: text(profile.worth),
      marriageHistory: text(profile.marriageHistory),
      hasChildren: text(profile.hasChildren),
      existingChildrenCount: text(profile.existingChildrenCount),
      custody: text(profile.custody),
      marriageTiming: text(profile.marriageTiming),
      children: text(profile.children),
      dualIncome: text(profile.dualIncome),
      housing: text(profile.housing),
      religion: text(profile.religion),
      smoking: text(profile.smoking),
      drinking: text(profile.drinking),
    },
  };
}
