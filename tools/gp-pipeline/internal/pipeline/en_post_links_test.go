package pipeline

import (
	"os"
	"path/filepath"
	"testing"
)

func TestRewriteEnglishPostTargets(t *testing.T) {
	dir := t.TempDir()
	write := func(name, status string) {
		fm := "---\ntitle: \"x\"\n"
		if status != "" {
			fm += "status: " + status + "\n"
		}
		if err := os.WriteFile(filepath.Join(dir, name+".mdx"), []byte(fm+"---\nbody\n"), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	write("mp-1-a", "")
	write("en-mp-1-a", "")
	write("mp-2-b", "") // no English version
	write("mp-3-c", "")
	write("en-mp-3-c", "taken-down") // English version not live
	write("mp-4-d", "retired")       // zh source not live
	write("en-mp-4-d", "")

	in := "---\ntitle: \"t\"\nnote: \"](/posts/mp-1-a/)\"\n---\n" +
		"See [a](/posts/mp-1-a/) and [full](https://gu-log.vercel.app/posts/mp-1-a).\n" +
		"<a href=\"/posts/mp-1-a\">a</a> [b](/posts/mp-2-b/) [c](/posts/mp-3-c/) [d](/posts/mp-4-d/)\n" +
		"```\n[a](/posts/mp-1-a/)\n```\n" +
		"Already [en](/en/posts/en-mp-1-a/).\n"
	want := "---\ntitle: \"t\"\nnote: \"](/posts/mp-1-a/)\"\n---\n" +
		"See [a](/en/posts/en-mp-1-a/) and [full](https://gu-log.vercel.app/en/posts/en-mp-1-a).\n" +
		"<a href=\"/en/posts/en-mp-1-a\">a</a> [b](/posts/mp-2-b/) [c](/posts/mp-3-c/) [d](/posts/mp-4-d/)\n" +
		"```\n[a](/posts/mp-1-a/)\n```\n" +
		"Already [en](/en/posts/en-mp-1-a/).\n"

	got, err := rewriteEnglishPostTargets([]byte(in), dir)
	if err != nil {
		t.Fatal(err)
	}
	if string(got) != want {
		t.Fatalf("got:\n%s\nwant:\n%s", got, want)
	}
}
