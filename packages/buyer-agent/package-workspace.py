"""Build the presentation workspace ZIP using its existing ChatGPT connection."""
import json
import sys
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile


def package(destination):
    source = Path(__file__).resolve().parent
    manifest = json.loads((source / "plugin.json").read_text())
    config = manifest["extensions"]["com.openai"]
    config["apps"] = "./.app.json"
    branding = config["interface"]
    files = [
        source / ".app.json",
        source / branding["logo"],
        source / branding["composerIcon"],
        *sorted((source / "skills").glob("*/SKILL.md")),
    ]
    with ZipFile(destination, "w", compression=ZIP_DEFLATED) as bundle:
        bundle.writestr("plugin.json", json.dumps(manifest, ensure_ascii=False, indent=2) + "\n")
        for path in files:
            bundle.write(path, path.relative_to(source))


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit("Usage: python3 package-workspace.py <output.zip>")
    package(Path(sys.argv[1]))
