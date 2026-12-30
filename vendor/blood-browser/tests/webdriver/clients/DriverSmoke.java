import java.nio.file.Path;
import java.time.Duration;
import org.openqa.selenium.By;
import org.openqa.selenium.OutputType;
import org.openqa.selenium.bidi.browsingcontext.BrowsingContext;
import org.openqa.selenium.bidi.browsingcontext.ReadinessState;
import org.openqa.selenium.chrome.ChromeDriver;
import org.openqa.selenium.chrome.ChromeDriverService;
import org.openqa.selenium.chrome.ChromeOptions;
import org.openqa.selenium.support.ui.WebDriverWait;

public class DriverSmoke {
    private static void check(boolean ok, String phase) {
        if (!ok) throw new AssertionError(phase);
    }
    public static void main(String[] args) {
        var service = new ChromeDriverService.Builder()
            .usingDriverExecutable(Path.of(args[0]).toAbsolutePath().toFile()).usingAnyFreePort().build();
        var options = new ChromeOptions().addArguments("--headless", "--no-sandbox");
        options.setCapability("webSocketUrl", true);
        var driver = new ChromeDriver(service, options);
        try {
            driver.get("data:text/html;charset=utf-8,<title>Search</title><input id=q>"
                + "<button onclick=\"setTimeout(() => document.querySelector('p').textContent = document.querySelector('input').value, 50)\">Go</button><p></p>");
            check(driver.getTitle().equals("Search"), "classic navigation");
            driver.findElement(By.id("q")).sendKeys("café");
            driver.findElement(By.cssSelector("button")).click();
            var result = driver.findElement(By.tagName("p"));
            new WebDriverWait(driver, Duration.ofSeconds(4)).until(d -> result.getText().equals("café"));
            check("café".equals(driver.executeScript("return arguments[0].textContent", result)), "element reference");
            check(driver.getScreenshotAs(OutputType.BASE64).startsWith("iVBORw0KGgo"), "classic screenshot");
            var tab = new BrowsingContext(driver, driver.getWindowHandle());
            tab.navigate("data:text/html,<title>BiDi</title>", ReadinessState.COMPLETE);
            check(driver.getTitle().equals("BiDi"), "BiDi navigation");
            check(tab.captureScreenshot().startsWith("iVBORw0KGgo"), "BiDi screenshot");
            System.out.println("Selenium Java classic + BiDi: passed");
        } finally { driver.quit(); }
    }
}
