package pipeline

import (
	"os"
	"path/filepath"
	"regexp"
	"strings"

	"github.com/chitienhsiehwork-ai/gu-log/tools/gp-pipeline/internal/frontmatter"
)

// enPostLinkRe matches a Markdown or href link to a zh-tw post, the same shape
// tests/content-invariants.test.ts checks ("英文文章的站內連結").
var enPostLinkRe = regexp.MustCompile("(\\]\\(|href=[\"'{`]+)(https://gu-log\\.vercel\\.app)?/posts/([a-z0-9-]+)(/?)")

// rewriteEnglishPostTargets points /posts/<slug> links in an English sidecar at
// /en/posts/en-<slug> when that English version is live. The translate prompt
// tells the model to keep internal links, so without this every link to a post
// that has an English version fails the content invariant above. Fenced code
// is left untouched; links whose English version is missing or not live stay
// on the zh-tw post.
func rewriteEnglishPostTargets(content []byte, postsDir string) ([]byte, error) {
	parsed, err := frontmatter.Parse(content)
	if err != nil {
		return nil, err
	}
	body := parsed.Body()
	head := content[:len(content)-len(body)]

	var out strings.Builder
	var fenceChar byte
	var fenceWidth int
	for _, line := range strings.SplitAfter(string(body), "\n") {
		char, width, isFence := markdownFence([]byte(line))
		switch {
		case fenceChar != 0:
			if isFence && char == fenceChar && width >= fenceWidth {
				fenceChar = 0
			}
		case isFence:
			fenceChar, fenceWidth = char, width
		default:
			line = enPostLinkRe.ReplaceAllStringFunc(line, func(m string) string {
				g := enPostLinkRe.FindStringSubmatch(m)
				if !postIsLive(postsDir, g[3]) || !postIsLive(postsDir, "en-"+g[3]) {
					return m
				}
				return g[1] + g[2] + "/en/posts/en-" + g[3] + g[4]
			})
		}
		out.WriteString(line)
	}
	return append(append([]byte{}, head...), out.String()...), nil
}

// postIsLive mirrors normalizeStatus in src/utils/post-status.ts: a post is
// live unless its status is deprecated, retired or taken-down.
func postIsLive(postsDir, slug string) bool {
	raw, err := os.ReadFile(filepath.Join(postsDir, slug+".mdx"))
	if err != nil {
		return false
	}
	parsed, err := frontmatter.Parse(raw)
	if err != nil {
		return false
	}
	status, _ := parsed.GetScalar("status")
	switch strings.Trim(status, `"'`) {
	case "deprecated", "retired", "taken-down":
		return false
	}
	return true
}
