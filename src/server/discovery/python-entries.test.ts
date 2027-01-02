import { expect, test } from "vitest";
import { extract } from "../semantics/extract";
import { pythonEntries } from "./python-entries";

async function discover(files: Record<string, string>, readme = "") {
	const texts = new Map(Object.entries(files));
	const units = await Promise.all(
		[...texts].map(([path, text]) => extract(path, text)),
	);
	return pythonEntries({ units }, texts, readme, []);
}

test("use the public alias and implementation, excluding stubs, hidden methods and unlisted imports", async () => {
	const entries = await discover({
		"src/garden/__init__.py":
			'from .plants import (Tree as Plant, spare)\n__all__ = ["Plant"]',
		"src/garden/plants.py": `class Tree:
    @overload
    def grow(self, n:int): ...
    def grow(self,n): return n
    def _hidden(self): pass
    def __call__(self): pass

def spare(): pass`,
	});
	expect(entries.map((e) => [e.line, e.label])).toEqual([
		[4, "Public API · Plant.grow"],
		[6, "Public API · Plant.__call__"],
	]);
});

test("resolve local URL view aliases and class registrations without guessing includes or dynamic expressions", async () => {
	const entries = await discover({
		"site/urls.py": `from django.urls import path, include
from . import views as v
urlpatterns = [
 path("show/", v.show),
 path("item/", v.Item.as_view()),
 path("nested/", include("other.urls")),
 path(prefix, v.skip),
 path("alias/", v.show),
]`,
		"site/views.py": "def show(): pass\nclass Item: pass\ndef skip(): pass",
	});
	expect(entries.map((e) => [e.path, e.line])).toEqual([
		["site/views.py", 1],
		["site/views.py", 2],
	]);
});
test("register bound handlers once and ignore unrelated command decorators", async () => {
	const entries = await discover({
		"api.py": `class Routes:
    def make(self):
        self.router.add_api_route("/a",self.launch)
        self.router.add_api_route("/b",self.launch)
    def launch(self): pass
@tool.command()
def unrelated(): pass`,
		"cli.py":
			"import typer\napp=typer.Typer()\n@app.command()\ndef launch(): pass",
	});
	expect(entries.map((e) => e.label)).toEqual([
		"API route · /a · Routes.launch",
		"CLI · launch",
	]);
});
test("avoid guessing ambiguous README modules and nested imports", async () => {
	const entries = await discover(
		{
			"a/lib/widgets.py": "def solve(): pass",
			"b/lib/widgets.py": "def solve(): pass",
			"a/lib/__init__.py": "def _prepare():\n    from .widgets import solve",
		},
		"from lib.widgets import solve",
	);
	expect(entries).toEqual([]);
});
test("follow lazy, chained, star and initializer exports without guessing", async () => {
	const entries = await discover({
		"lib/__init__.py": `from typing import TYPE_CHECKING
if TYPE_CHECKING:
    from .mid import Engine as Engine
from .tools import *
from .loop import missing
def build(): pass
def _private(): pass`,
		"lib/mid.py": "from .engine import Engine",
		"lib/engine.py": "class Engine:\n    def start(self): pass",
		"lib/tools.py": '__all__ = ["cut"]\ndef cut(): pass\ndef unlisted(): pass',
		"lib/loop.py": "from . import missing",
	});
	expect(entries.map((e) => e.label).sort()).toEqual([
		"Public API · Engine.start",
		"Public API · build",
		"Public API · cut",
	]);
});
test("refuse a name offered by two star imports", async () => {
	const entries = await discover({
		"lib/__init__.py": "from .a import *\nfrom .b import *",
		"lib/a.py": "def same(): pass",
		"lib/b.py": "def same(): pass\ndef only(): pass",
	});
	expect(entries.map((e) => e.label)).toEqual(["Public API · only"]);
});
test("expose inherited methods, instances and attribute clients once", async () => {
	const entries = await discover({
		"lib/__init__.py": `from ._core import Client, Log as _Log
__all__ = ["Client", "log"]
log = _Log()`,
		"lib/_core.py": `class Base:
    def close(self): pass
    def send(self): pass
class Messages:
    def create(self): pass
class Client(Base):
    def send(self): pass
    @property
    def messages(self):
        from lib._core import Messages
        return Messages(self)
class Log:
    def info(self): pass`,
	});
	expect(entries.map((e) => [e.line, e.label.slice(13)])).toEqual([
		[7, "Client.send"],
		[9, "Client.messages"],
		[2, "Client.close"],
		[13, "log.info"],
		[5, "messages.create"],
	]);
});
test("a README star import exposes a single-module library", async () => {
	const files = { "tiny.py": "def go(): pass\ndef _no(): pass" };
	expect(await discover(files)).toEqual([]);
	expect(
		(await discover(files, "    from tiny import *")).map((e) => e.label),
	).toEqual(["Public API · go"]);
});
test("register HTTP methods of resource classes", async () => {
	const entries = await discover({
		"app.py": `from views import Item, Page
api.add_resource(Item, "/items/<int:id>")
app.add_url_rule("/page", view_func=Page.as_view("page"))
@ns.route("")
class Inline:
    def post(self): pass
    def helper(self): pass`,
		"views.py": `class Item:
    def get(self, id): pass
    def delete(self, id): pass
class Page:
    def get(self): pass`,
	});
	expect(entries.map((e) => [e.path, e.label])).toEqual([
		["views.py", "GET /items/{id}"],
		["views.py", "DELETE /items/{id}"],
		["views.py", "GET /page"],
		["app.py", "POST /"],
	]);
	expect(entries.every((e) => e.router)).toBe(true);
});
