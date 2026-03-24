def build_news_prompt(text: str):
    text = text[:600]

    return f"""
            Create a cinematic, dramatic financial breaking-news poster background.

            Theme: global crisis, markets volatility, war tension.

            Use the following news to guide visual elements:

            {text}

            Style:
            - dramatic lighting
            - smoke, flags, military or economic symbols
            - world map, falling charts, oil, gold, bitcoin etc
            - no text on image
            - realistic
            """
