import os
import re

# ============================================================
# Dark Mode Token Replacement Script for EduTrack
# Maps every light-palette class token to its dark equivalent.
# ============================================================

# Files to process (relative paths)
FILES = [
    "src/App.tsx",
    "src/components/Navigation.tsx",
    "src/components/HomeView.tsx",
    "src/components/ScheduleView.tsx",
    "src/components/TasksView.tsx",
    "src/components/AlertsView.tsx",
    "src/components/NotesAndPapersTab.tsx",
    "src/components/VideoImportTab.tsx",
    "src/components/SettingsModal.tsx",
    "src/components/AddClassModal.tsx",
    "src/components/ClassDetailsModal.tsx",
    "src/components/ui/EduModal.tsx",
    "src/components/ui/EduInput.tsx",
    "src/components/ui/EduTextArea.tsx",
    "src/components/ui/EduSelect.tsx",
    "src/components/ui/EduSwitch.tsx",
    "src/components/ui/EduCheckbox.tsx",
    "src/components/ui/EduDatePicker.tsx",
    "src/components/ui/EduTimePicker.tsx",
]

# Simple string replacements (no regex) ordered most-specific first
REPLACEMENTS = [
    # Surfaces / backgrounds
    ("bg-[#F7F6F3]/90",     "bg-[#0F1115]/90"),
    ("bg-[#F7F6F3]/95",     "bg-[#0F1115]/95"),
    ("bg-[#F7F6F3]",        "bg-[#0F1115]"),
    ("bg-[#F8FAFC]",        "bg-[#1E222B]"),
    ("bg-[#F1F5F9]",        "bg-[#1E222B]"),
    ("bg-white/95",         "bg-[#171A20]/95"),
    ("bg-white/90",         "bg-[#171A20]/90"),
    ("bg-white",            "bg-[#171A20]"),
    ("bg-[#EFEFED]",        "bg-[#1E222B]"),
    # Hover backgrounds
    ("hover:bg-[#F7F6F3]",  "hover:bg-[#1E222B]"),
    ("hover:bg-[#EFEFED]",  "hover:bg-[#1E222B]"),
    ("hover:bg-[#F1F5F9]",  "hover:bg-[#1E222B]"),
    ("hover:bg-[#F8FAFC]",  "hover:bg-[#1E222B]"),
    ("hover:bg-[#2D2D30]",  "hover:bg-[#2A2F38]"),
    # Borders / dividers
    ("border-[#E5E7EB]",    "border-[#2A2F38]"),
    ("border-[#D1D5DB]",    "border-[#2A2F38]"),
    ("border-[#CBD5E1]",    "border-[#2A2F38]"),
    ("hover:border-[#CBD5E1]","hover:border-[#3A4151]"),
    ("hover:border-[#64748B]/40","hover:border-[#A8B3C7]/40"),
    # Focus / ring
    ("focus:border-[#64748B]","focus:border-[#A8B3C7]"),
    ("focus:ring-[#64748B]/20","focus:ring-[#A8B3C7]/20"),
    ("ring-rose-500/20",    "ring-[#C97C7C]/20"),
    ("focus:border-rose-500","focus:border-[#C97C7C]"),
    ("border-rose-400",     "border-[#C97C7C]"),
    # Text colors
    ("text-[#1C1C1E]",      "text-[#F5F5F3]"),
    ("text-[#2D2D30]",      "text-[#F5F5F3]"),
    ("text-[#6B7280]",      "text-[#9CA3AF]"),
    ("text-[#4B5563]",      "text-[#9CA3AF]"),
    ("text-[#64748B]",      "text-[#A8B3C7]"),
    ("text-[#476A50]",      "text-[#7FA38A]"),
    ("text-[#52795B]",      "text-[#7FA38A]"),
    ("text-[#84A98C]",      "text-[#7FA38A]"),
    ("hover:text-[#1C1C1E]","hover:text-[#F5F5F3]"),
    ("hover:text-[#64748B]","hover:text-[#A8B3C7]"),
    # text-white -> keep as is for dark bg inverted buttons, but on dark card labels swap
    # We'll keep text-white as-is since dark buttons have dark bg
    # Accent / success bg
    ("bg-[#84A98C]/15",     "bg-[#7FA38A]/20"),
    ("bg-[#84A98C]/10",     "bg-[#7FA38A]/15"),
    ("bg-[#84A98C]",        "bg-[#7FA38A]"),
    ("bg-[#64748B]/10",     "bg-[#A8B3C7]/10"),
    ("bg-[#64748B]/15",     "bg-[#A8B3C7]/15"),
    ("bg-[#64748B]",        "bg-[#A8B3C7]"),
    ("bg-[#1C1C1E]",        "bg-[#F5F5F3]"),
    # Placeholder
    ("placeholder-[#9CA3AF]","placeholder-[#3A4151]"),
    # Error
    ("text-rose-500",       "text-[#C97C7C]"),
    ("text-rose-700",       "text-[#C97C7C]"),
    ("bg-rose-50",          "bg-[#C97C7C]/10"),
    ("border-rose-200",     "border-[#C97C7C]/30"),
    # Priority badges
    ("bg-amber-50",         "bg-[#2A2010]"),
    ("text-amber-700",      "text-amber-400"),
    ("border-amber-200",    "border-amber-700/40"),
    ("bg-slate-100",        "bg-[#1E222B]"),
    ("text-slate-700",      "text-[#A8B3C7]"),
    ("border-slate-200",    "border-[#2A2F38]"),
    # Backdrop
    ("bg-black/25",         "bg-black/60"),
    # Inverted (near-black) button special case: after bg-[#F5F5F3] above flips bg-[#1C1C1E]
    # so revert the button text that was white on dark bg -> now dark on light bg
    ("bg-[#F5F5F3] hover:bg-[#2A2F38] text-[#F5F5F3]", "bg-[#F5F5F3] hover:bg-[#E0E0DE] text-[#1C1C1E]"),
]

def process_file(filepath):
    try:
        with open(filepath, 'r', encoding='utf-8') as f:
            content = f.read()
    except FileNotFoundError:
        print(f"  SKIP (not found): {filepath}")
        return

    original = content
    for old, new in REPLACEMENTS:
        content = content.replace(old, new)

    if content != original:
        with open(filepath, 'w', encoding='utf-8') as f:
            f.write(content)
        print(f"  UPDATED: {filepath}")
    else:
        print(f"  unchanged: {filepath}")

if __name__ == "__main__":
    print("Starting dark mode token replacement...")
    for fp in FILES:
        process_file(fp)
    print("All done.")

