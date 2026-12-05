# Install WakilKu locally

The ChatGPT desktop plugin connects to the WakilKu server running on your machine. Start the server from the repository checkout using the [run instructions](README.md#run-locally).

1. From the repository root, run `codex plugin marketplace add .` to register the local catalogue. Restart ChatGPT desktop to refresh the Plugins directory.
2. In **Plugins**, choose **WakilKu Local**, select **WakilKu** and install it. The package displays the WakilKu brand icon.
3. Ask “Use WakilKu to find bakery items under RM30 around Puchong.” Check the server terminal for a `search_products` call.

For your presentation account, follow the [dot connection instructions](README.md#connect-the-presentation-dot) to connect a reachable endpoint. [OpenAI packaging guide](https://developers.openai.com/plugins/build/plugins)

## Update the presentation listing

1. After the package changes, refresh the local marketplace and reopen WakilKu. Its listing metadata and three conversation starters live in [plugin.json](plugin.json). The [square logo](assets/icon-256.png) is a 256px PNG under 10 KB.
2. To update an editable cloud listing, open **Plugins → WakilKu → … → Edit** in the workspace that owns it. Copy the summary and description from the manifest, select **Save and publish**, then reopen the listing to confirm. An owner can change the name and logo of an existing custom MCP connection under **Apps settings → WakilKu → Manage** when that option is available. [OpenAI plugin editing guide](https://help.openai.com/en/articles/20001256-plugins-in-chatgpt) · [Custom MCP connection settings](https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt)
3. If the workspace imported the plugin from GitHub, update its source and sync the import in the workspace’s plugin settings. Reopen the plugin to check its logo and listing. In a fresh conversation with the presentation dot, run the first starter and check the server log for the catalogue lookup. [OpenAI packaging guide](https://developers.openai.com/plugins/build/plugins)

## Workspace ZIP

From this directory, run `python3 package-workspace.py wakilku-workspace.zip`. The ZIP includes the listing, logos, shopper skills and a reference to the existing WakilKu ChatGPT connection. Local desktop development uses the HTTP endpoint in `mcp.json`; the workspace ZIP resolves its tools through `.app.json`.

For an existing manually uploaded workspace package, open its details and select **Upload new version**. For a first workspace package, an administrator can choose **Admin console → Plugins → Add → Upload plugin**. That creates a package listing backed by the registered app. To update the existing custom MCP connection’s name or logo in place, use its **Manage** option above. After upload, verify that the workspace can use the referenced app and test the shopping flow from dot. [Workspace ZIP updates](https://help.openai.com/en/articles/20001256-plugins-in-chatgpt)
