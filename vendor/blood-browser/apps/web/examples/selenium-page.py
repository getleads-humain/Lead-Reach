# First: blood-browser serve --webdriver
from selenium import webdriver

options = webdriver.ChromeOptions()
browser = webdriver.Remote('http://127.0.0.1:9222', options=options)

browser.get('https://example.com')
print(browser.title)
browser.save_screenshot('page.png')

browser.quit()
