# Install WakilKu locally

The ChatGPT desktop plugin connects to the WakilKu server running on your machine. Start the server from the repository checkout using the [run instructions](README.md#run-locally).

1. From the repository root, run `codex plugin marketplace add .` to register the local catalogue. Restart ChatGPT desktop to refresh the Plugins directory.
2. In **Plugins**, choose **WakilKu Local**, select **WakilKu** and install it. The package displays the WakilKu brand icon.
3. Ask “Use WakilKu to find bakery items under RM30 around Puchong.” Check the server terminal for a `search_products` call.

For your presentation account, follow the [dot connection instructions](README.md#connect-the-presentation-dot) to connect a reachable endpoint. [OpenAI packaging guide](https://developers.openai.com/plugins/build/plugins)
