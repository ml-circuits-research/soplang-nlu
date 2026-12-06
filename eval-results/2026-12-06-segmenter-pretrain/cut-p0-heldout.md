| Subset | texts | Model | exact cut | boundary F1 | piece F1 | attach (all) | attach (found) |
| --- | ---: | --- | ---: | ---: | ---: | ---: | ---: |
| all | 15000 | segmenter f0 | 86.2% | 89.9% | 85.1% | 71.2% | 89.1% |
| all | 15000 | segmenter p0 (pretrained) | 87.7% | 91.5% | 87.0% | 74.7% | 90.3% |
| real-segments | 5000 | segmenter f0 | 79.1% | 87.6% | 78.3% | 64.8% | 86.3% |
| real-segments | 5000 | segmenter p0 (pretrained) | 81.3% | 89.8% | 81.2% | 68.9% | 87.9% |
| real-segments-pieces | 5000 | segmenter f0 | 89.4% | 85.6% | 87.3% | 69.8% | 89.4% |
| real-segments-pieces | 5000 | segmenter p0 (pretrained) | 91.1% | 88.4% | 89.4% | 75.3% | 91.0% |
| real-segments-pieces, 1-20 words | 4908 | segmenter f0 | 90.1% | 86.8% | 88.2% | 71.0% | 89.8% |
| real-segments-pieces, 1-20 words | 4908 | segmenter p0 (pretrained) | 91.6% | 89.3% | 90.2% | 76.2% | 91.3% |
| real-segments-pieces, 21+ words | 92 | segmenter f0 | 53.3% | 66.3% | 57.1% | 47.4% | 80.4% |
| real-segments-pieces, 21+ words | 92 | segmenter p0 (pretrained) | 62.0% | 73.2% | 63.5% | 57.7% | 84.9% |
| real-segments, 1-20 words | 3771 | segmenter f0 | 90.6% | 93.2% | 90.3% | 80.8% | 93.1% |
| real-segments, 1-20 words | 3771 | segmenter p0 (pretrained) | 92.0% | 94.4% | 91.9% | 83.1% | 94.0% |
| real-segments, 21+ words | 1229 | segmenter f0 | 43.9% | 84.1% | 63.7% | 54.0% | 80.4% |
| real-segments, 21+ words | 1229 | segmenter p0 (pretrained) | 48.3% | 86.8% | 68.2% | 59.2% | 82.8% |
| syntactic pool | 5000 | segmenter f0 | 89.9% | 95.4% | 91.3% | 82.5% | 92.8% |
| syntactic pool | 5000 | segmenter p0 (pretrained) | 90.7% | 95.6% | 92.0% | 84.2% | 93.6% |
| syntactic pool, 1-20 words | 4701 | segmenter f0 | 91.3% | 95.6% | 92.2% | 84.2% | 93.6% |
| syntactic pool, 1-20 words | 4701 | segmenter p0 (pretrained) | 91.9% | 95.7% | 92.6% | 85.3% | 94.2% |
| syntactic pool, 21+ words | 299 | segmenter f0 | 68.6% | 94.9% | 85.8% | 76.6% | 89.8% |
| syntactic pool, 21+ words | 299 | segmenter p0 (pretrained) | 71.6% | 95.5% | 87.6% | 80.5% | 91.3% |
