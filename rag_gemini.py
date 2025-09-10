import os
import time
from dotenv import load_dotenv
import google.generativeai as genai
from google.api_core.exceptions import ResourceExhausted

from langchain_community.document_loaders import PyPDFLoader
from langchain.text_splitter import RecursiveCharacterTextSplitter
from langchain_community.vectorstores import FAISS
from langchain_google_genai import GoogleGenerativeAIEmbeddings

# -----------------------
# Load API Key
# -----------------------
load_dotenv()
API_KEY = os.getenv("GOOGLE_API_KEY")

if not API_KEY:
    raise ValueError("❌ GOOGLE_API_KEY not found in .env file")

print("✅ API Key loaded successfully")

genai.configure(api_key=API_KEY)

# -----------------------
# Load PDF
# -----------------------
pdf_path = "sample.pdf"  # change this to your PDF path
loader = PyPDFLoader(pdf_path)
documents = loader.load()
print("📄 PDF loaded successfully")

# -----------------------
# Split into Chunks
# -----------------------
text_splitter = RecursiveCharacterTextSplitter(chunk_size=1000, chunk_overlap=200)
docs = text_splitter.split_documents(documents)

# -----------------------
# Build or Load FAISS Index
# -----------------------
embeddings = GoogleGenerativeAIEmbeddings(model="models/embedding-001")
faiss_index_path = "faiss_index"

if os.path.exists(faiss_index_path):
    vectorstore = FAISS.load_local(faiss_index_path, embeddings, allow_dangerous_deserialization=True)
    print("📂 FAISS index loaded successfully")
else:
    vectorstore = FAISS.from_documents(docs, embeddings)
    vectorstore.save_local(faiss_index_path)
    print("✅ FAISS index built and saved successfully")

retriever = vectorstore.as_retriever(search_kwargs={"k": 6})  # only top-2 docs

# -----------------------
# Gemini Model
# -----------------------
model = genai.GenerativeModel("gemini-1.5-flash")  # ⚡ use flash for better quota

# -----------------------
# Main Q&A Loop
# -----------------------
while True:
    query = input("\n❓ Ask a question about the PDF (or type 'exit'): ")
    if query.lower() in ["exit", "quit"]:
        break

    context_docs = retriever.invoke(query)
    context_text = "\n\n".join([doc.page_content for doc in context_docs])

    prompt = f"""You are an assistant with access to a document.
Answer the question based ONLY on the content below.
If the answer seems cut off, continue and complete it from the context.
Explain it in simple language also give it point wise and Short.


Context:
{context_text}

Question: {query}
Answer:"""

    # Retry logic in case of quota error
    for attempt in range(3):  # try max 3 times
        try:
            response = model.generate_content(prompt)
            print("\n💡 Answer:", response.text)
            break
        except ResourceExhausted:
            wait_time = 30
            print(f"⚠️ Quota exceeded. Retrying in {wait_time} seconds...")
            time.sleep(wait_time)
    else:
        print("❌ Failed after multiple retries. Try again later.")
