// Run in the pinned chromedp module.
package main

import (
	"context"
	"github.com/chromedp/cdproto/browser"
	"github.com/chromedp/cdproto/cdp"
	"github.com/chromedp/cdproto/target"
	c "github.com/chromedp/chromedp"
	"os"
	"path/filepath"
	"time"
)

func run(ctx context.Context, actions ...c.Action) {
	if err := c.Run(ctx, actions...); err != nil {
		panic(err)
	}
}

func check(actual, expected string) {
	if actual != expected {
		panic(actual + " != " + expected)
	}
}

func main() {
	opts := append(c.DefaultExecAllocatorOptions[:], c.ExecPath(os.Getenv("BINARY")))
	alloc, stop := c.NewExecAllocator(context.Background(), opts...)
	defer stop()
	ctx, cancel := c.NewContext(alloc)
	defer cancel()
	site := os.Getenv("SITE")
	run(ctx, c.Navigate(site))
	var text string
	click := func(s string) c.Action { return c.Click("#"+s, c.ByQuery) }
	fill := func(s, v string) c.Action { return c.SendKeys("#"+s, v, c.ByQuery) }
	switch os.Getenv("FLOW") {
	case "checkout":
		run(ctx, fill("name", "ada"), fill("pin", "123"), click("login"), fill("q", "tea"), click("find"), click("add"), click("pay"), c.Text("#paid", &text, c.ByQuery))
		check(text, "Paid $4")
	case "files":
		path := os.Getenv("FILE")
		run(ctx, browser.SetDownloadBehavior(browser.SetDownloadBehaviorBehaviorAllow).WithDownloadPath(filepath.Dir(path)), c.SetUploadFiles("#file", []string{path}, c.ByQuery), click("send"), click("download"))
		for {
			if _, err := os.Stat(filepath.Join(filepath.Dir(path), "receipt.txt")); err == nil {
				break
			}
			time.Sleep(50 * time.Millisecond)
		}
	case "history":
		run(ctx, click("next"), c.Location(&text))
		check(text, site+"offers")
		run(ctx, c.NavigateBack(), c.Title(&text))
		check(text, "Store")
	case "scroll":
		for _, id := range []string{"#batch1", "#batch2"} {
			run(ctx, c.Evaluate("window.scrollTo(0,document.body.scrollHeight)", nil), c.WaitReady(id, c.ByQuery))
		}
	case "popup":
		ch := c.WaitNewTarget(ctx, func(info *target.Info) bool { return info.Type == "page" })
		run(ctx, click("help"))
		popup, close := c.NewContext(ctx, c.WithTargetID(<-ch))
		run(popup, c.WaitReady("#support", c.ByQuery), c.Title(&text))
		check(text, "Support")
		close()
		run(ctx, c.Title(&text))
		check(text, "Store")
	case "frame":
		var frames []*cdp.Node
		run(ctx, c.Nodes("#frame", &frames, c.ByQuery))
		from := c.FromNode(frames[0])
		run(ctx, c.Click("#claim", c.ByQuery, from), c.Text("#claim", &text, c.ByQuery, from))
		check(text, "Claimed")
	default:
		panic("unknown flow")
	}
}
