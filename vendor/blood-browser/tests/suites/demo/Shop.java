import java.nio.file.*;
import java.util.*;
import java.time.Duration;
import org.openqa.selenium.*;
import org.openqa.selenium.chrome.*;

class Shop {
    static ChromeDriver d;
    static WebElement el(String id) { return d.findElement(By.id(id)); }
    static void check(String expected, String actual) {
        if (!expected.equals(actual)) throw new AssertionError(actual);
    }

    public static void main(String[] args) throws Exception {
        String site = System.getenv("SITE");
        Path file = Path.of(System.getenv("FILE"));
        System.setProperty("webdriver.chrome.driver", System.getenv("DRIVER"));
        ChromeOptions o = new ChromeOptions();
        o.setBinary(System.getenv("BINARY"));
        o.addArguments("--headless");
        o.setExperimentalOption("prefs", Map.of("download.default_directory", file.getParent().toString()));
        d = new ChromeDriver(o);
        try {
            d.manage().timeouts().implicitlyWait(Duration.ofSeconds(4));
            d.get(site);
            switch (System.getenv("FLOW")) {
            case "checkout":
                el("name").sendKeys("ada"); el("pin").sendKeys("123"); el("login").click();
                el("q").sendKeys("tea"); el("find").click(); el("add").click(); el("pay").click();
                check("Paid $4", el("paid").getText()); break;
            case "files":
                el("file").sendKeys(file.toString()); el("send").click(); el("download").click();
                while (!Files.exists(file.resolveSibling("receipt.txt"))) Thread.sleep(100);
                break;
            case "scroll":
                for (int i=1; i<=2; ++i) {
                    d.executeScript("window.scrollTo(0,document.body.scrollHeight)");
                    el("batch" + i);
                }
                break;
            case "history":
                el("next").click(); check(site + "offers", d.getCurrentUrl());
                d.navigate().back(); check("Store", d.getTitle()); break;
            case "popup":
                String parent = d.getWindowHandle(); el("help").click();
                while (d.getWindowHandles().size() == 1) Thread.sleep(100);
                for (String id : d.getWindowHandles()) if (!id.equals(parent)) d.switchTo().window(id);
                el("support"); check("Support", d.getTitle()); d.close();
                d.switchTo().window(parent); check("Store", d.getTitle()); break;
            case "frame":
                d.switchTo().frame(el("frame"));
                el("claim").click(); check("Claimed", el("claim").getText());
                d.switchTo().defaultContent(); break;
            default: throw new IllegalArgumentException();
            }
        } finally { d.quit(); }
    }
}
