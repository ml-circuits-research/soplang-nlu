| Subset | texts | Model | exact cut | boundary F1 | piece F1 | attach (all) | attach (found) |
| --- | ---: | --- | ---: | ---: | ---: | ---: | ---: |
| all | 15000 | segmenter f0 | 86.2% | 89.9% | 85.1% | 71.2% | 89.1% |
| all | 15000 | tiny cutter it3 | 84.1% | 88.9% | 83.4% | 68.8% | 89.0% |
| all (not in the cutter's training rows) | 10185 | segmenter f0 | 89.0% | 91.0% | 88.2% | 75.3% | 90.9% |
| all (not in the cutter's training rows) | 10185 | tiny cutter it3 | 85.9% | 88.3% | 85.0% | 69.0% | 88.5% |
| real-segments | 5000 | segmenter f0 | 79.1% | 87.6% | 78.3% | 64.8% | 86.3% |
| real-segments | 5000 | tiny cutter it3 | 78.5% | 87.8% | 78.2% | 64.5% | 87.5% |
| real-segments (not in the cutter's training rows) | 964 | segmenter f0 | 78.9% | 87.9% | 78.2% | 65.9% | 86.6% |
| real-segments (not in the cutter's training rows) | 964 | tiny cutter it3 | 75.0% | 85.0% | 74.7% | 58.2% | 81.3% |
| real-segments-pieces | 5000 | segmenter f0 | 89.4% | 85.6% | 87.3% | 69.8% | 89.4% |
| real-segments-pieces | 5000 | tiny cutter it3 | 85.6% | 80.9% | 82.7% | 61.0% | 86.7% |
| real-segments-pieces (not in the cutter's training rows) | 4991 | segmenter f0 | 89.4% | 85.6% | 87.3% | 69.8% | 89.4% |
| real-segments-pieces (not in the cutter's training rows) | 4991 | tiny cutter it3 | 85.6% | 80.9% | 82.7% | 61.0% | 86.7% |
| real-segments-pieces, 1-20 words | 4908 | segmenter f0 | 90.1% | 86.8% | 88.2% | 71.0% | 89.8% |
| real-segments-pieces, 1-20 words | 4908 | tiny cutter it3 | 86.4% | 82.0% | 83.8% | 62.3% | 86.9% |
| real-segments-pieces, 1-20 words (not in the cutter's training rows) | 4899 | segmenter f0 | 90.1% | 86.8% | 88.2% | 71.0% | 89.8% |
| real-segments-pieces, 1-20 words (not in the cutter's training rows) | 4899 | tiny cutter it3 | 86.4% | 82.0% | 83.8% | 62.3% | 86.9% |
| real-segments-pieces, 21+ words | 92 | segmenter f0 | 53.3% | 66.3% | 57.1% | 47.4% | 80.4% |
| real-segments-pieces, 21+ words | 92 | tiny cutter it3 | 43.5% | 63.2% | 46.5% | 37.2% | 80.6% |
| real-segments-pieces, 21+ words (not in the cutter's training rows) | 92 | segmenter f0 | 53.3% | 66.3% | 57.1% | 47.4% | 80.4% |
| real-segments-pieces, 21+ words (not in the cutter's training rows) | 92 | tiny cutter it3 | 43.5% | 63.2% | 46.5% | 37.2% | 80.6% |
| real-segments, 1-20 words | 3771 | segmenter f0 | 90.6% | 93.2% | 90.3% | 80.8% | 93.1% |
| real-segments, 1-20 words | 3771 | tiny cutter it3 | 90.1% | 92.8% | 89.9% | 79.7% | 93.8% |
| real-segments, 1-20 words (not in the cutter's training rows) | 705 | segmenter f0 | 90.6% | 93.1% | 90.3% | 81.6% | 93.6% |
| real-segments, 1-20 words (not in the cutter's training rows) | 705 | tiny cutter it3 | 88.1% | 89.5% | 87.2% | 72.3% | 90.1% |
| real-segments, 21+ words | 1229 | segmenter f0 | 43.9% | 84.1% | 63.7% | 54.0% | 80.4% |
| real-segments, 21+ words | 1229 | tiny cutter it3 | 42.7% | 84.7% | 64.2% | 54.2% | 82.1% |
| real-segments, 21+ words (not in the cutter's training rows) | 259 | segmenter f0 | 47.1% | 84.7% | 64.4% | 55.9% | 81.0% |
| real-segments, 21+ words (not in the cutter's training rows) | 259 | tiny cutter it3 | 39.4% | 82.3% | 60.4% | 49.1% | 74.4% |
| syntactic pool | 5000 | segmenter f0 | 89.9% | 95.4% | 91.3% | 82.5% | 92.8% |
| syntactic pool | 5000 | tiny cutter it3 | 88.2% | 94.2% | 89.8% | 79.9% | 92.2% |
| syntactic pool (not in the cutter's training rows) | 4230 | segmenter f0 | 90.8% | 95.4% | 91.8% | 82.9% | 93.3% |
| syntactic pool (not in the cutter's training rows) | 4230 | tiny cutter it3 | 88.7% | 93.8% | 89.9% | 79.0% | 92.0% |
| syntactic pool, 1-20 words | 4701 | segmenter f0 | 91.3% | 95.6% | 92.2% | 84.2% | 93.6% |
| syntactic pool, 1-20 words | 4701 | tiny cutter it3 | 89.6% | 94.2% | 90.6% | 81.5% | 93.1% |
| syntactic pool, 1-20 words (not in the cutter's training rows) | 4025 | segmenter f0 | 91.8% | 95.5% | 92.5% | 84.3% | 93.9% |
| syntactic pool, 1-20 words (not in the cutter's training rows) | 4025 | tiny cutter it3 | 89.9% | 93.7% | 90.5% | 80.4% | 93.0% |
| syntactic pool, 21+ words | 299 | segmenter f0 | 68.6% | 94.9% | 85.8% | 76.6% | 89.8% |
| syntactic pool, 21+ words | 299 | tiny cutter it3 | 65.9% | 94.2% | 84.7% | 74.4% | 88.9% |
| syntactic pool, 21+ words (not in the cutter's training rows) | 205 | segmenter f0 | 70.2% | 95.2% | 86.7% | 76.9% | 90.8% |
| syntactic pool, 21+ words (not in the cutter's training rows) | 205 | tiny cutter it3 | 66.8% | 94.5% | 85.3% | 73.2% | 87.6% |
